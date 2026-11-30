/**
 * attention-notify — Client half.
 *
 * Owns the notification when the page is alive, because only the page can map a
 * click back to a Session (`uiWorkspace.openSession`). Watches
 * `ctx.uiSession.pendingInteractions` — the Client view of every request blocking
 * a Session — and raises one system notification per blocked Session.
 *
 * Failure policy: every seam is feature-detected. If DSH renames
 * `pendingInteractions` or drops `openSession`, this module logs once and goes
 * quiet; it never throws into the Client. The row window.__attentionNotify
 * records what happened, so a five-second check in DevTools answers "did it load".
 */
window.__ModuleLoader__.load({
  id: 'dsh-attention-notify',
  factory() {
    const CHINESE = (navigator.language || '').toLowerCase().startsWith('zh')
    const COPY = {
      approval: { zh: '需要你审批', en: 'Approval needed' },
      question: { zh: '需要你回答', en: 'Question waiting' },
      'plan-review': { zh: '需要你审阅计划', en: 'Plan review waiting' },
    }
    const FALLBACK = { zh: '需要你处理', en: 'Waiting for you' }

    function heading(kind) {
      const copy = Object.hasOwn(COPY, kind) ? COPY[kind] : FALLBACK
      return CHINESE ? copy.zh : copy.en
    }

    function detailOf(interaction) {
      const parts = []
      if (typeof interaction.toolName === 'string' && interaction.toolName !== '') parts.push(interaction.toolName)
      const reason = interaction.displayReason ?? interaction.reason
      if (typeof reason === 'string' && reason.trim() !== '') parts.push(reason.trim())
      const first = Array.isArray(interaction.questions) ? interaction.questions[0] : undefined
      if (typeof first?.question === 'string' && first.question.trim() !== '') parts.push(first.question.trim())
      return parts.join(' — ')
    }

    return {
      inject: ['uiSession', 'sessions'],
      apply(ctx) {
        const state = { applied: true, raised: 0, lastError: null, seam: true }
        window.__attentionNotify = state

        const pending = ctx.get('uiSession')?.pendingInteractions
        if (typeof pending?.getSnapshot !== 'function' || typeof pending?.subscribe !== 'function') {
          state.seam = false
          state.lastError = 'uiSession.pendingInteractions is unavailable'
          console.warn('[attention-notify] uiSession.pendingInteractions is unavailable — notifications stay off until this plugin is updated for the running DSH version.')
          return
        }
        if (typeof Notification === 'undefined') {
          state.lastError = 'no Notification API in this webview'
          console.warn('[attention-notify] this webview exposes no Notification API — notifications stay off.')
          return
        }
        if (Notification.permission === 'default') {
          try { void Notification.requestPermission() } catch (error) {
            state.lastError = String(error)
            console.warn('[attention-notify] notification permission was not granted', error)
          }
        }

        /** Notifications still on screen, by Session. */
        const live = new Map()

        function titleOf(sessionId) {
          const list = ctx.get('sessions')?.list
          const snapshot = typeof list?.getSnapshot === 'function' ? list.getSnapshot() : undefined
          const row = snapshot?.byId?.[sessionId]
          return typeof row?.displayTitle === 'string' && row.displayTitle !== '' ? row.displayTitle : String(sessionId)
        }

        function openSession(sessionId) {
          const workspace = ctx.get('uiWorkspace')
          if (typeof workspace?.openSession !== 'function') {
            state.lastError = 'uiWorkspace.openSession is unavailable'
            console.warn('[attention-notify] uiWorkspace.openSession is unavailable — a click cannot open the Session.')
            return
          }
          try {
            window.focus()
            workspace.openSession(sessionId)
          } catch (error) {
            state.lastError = String(error)
            console.warn('[attention-notify] could not open the Session', error)
          }
        }

        function notify(sessionId, interaction) {
          if (Notification.permission === 'denied') return
          const detail = detailOf(interaction)
          const session = titleOf(sessionId)
          const body = detail === '' ? session : `${session}\n${detail}`
          try {
            // No `tag` and no `renotify`: Chromium turns those into `replaces_id`
            // hints that DeepinNotifications (the daemon on this desktop) silently
            // drops, so a tagged card never appears at all. Replace the previous
            // card for the same Session by closing it ourselves instead.
            const stale = live.get(sessionId)
            if (stale !== undefined) { try { stale.close() } catch {} }
            const shown = new Notification(heading(interaction.kind), { body })
            shown.onclick = () => {
              openSession(sessionId)
              try { shown.close() } catch {}
            }
            shown.onclose = () => {
              if (live.get(sessionId) === shown) live.delete(sessionId)
            }
            live.set(sessionId, shown)
            state.raised += 1
          } catch (error) {
            state.lastError = String(error)
            console.warn('[attention-notify] could not raise a system notification', error)
          }
        }

        ctx.effect(() => {
          let previous = pending.getSnapshot()
          const stop = pending.subscribe(() => {
            const next = pending.getSnapshot()
            for (const [sessionId, interaction] of next) {
              const before = previous.get(sessionId)
              // A replacement request carries a new key; an equal key is the same request.
              if (before !== undefined && before.key === interaction.key) continue
              notify(sessionId, interaction)
            }
            // The block is gone (answered, withdrawn, session closed): drop its card.
            for (const [sessionId, shown] of [...live]) {
              if (next.has(sessionId)) continue
              try { shown.close() } catch {}
              live.delete(sessionId)
            }
            previous = next
          })
          return () => {
            stop()
            for (const shown of live.values()) { try { shown.close() } catch {} }
            live.clear()
          }
        }, 'attention-notify: pending interactions')

        // Debug hooks: `open(id)` drives the same navigation a card click uses, so the
        // jump can be tested without racing a real block. `last` is the newest card.
        state.open = openSession
        state.sessions = () => {
          const list = ctx.get('sessions')?.list
          const snapshot = typeof list?.getSnapshot === 'function' ? list.getSnapshot() : undefined
          return snapshot === undefined ? [] : Object.values(snapshot.byId).map(row => [row.id, row.displayTitle])
        }

        console.info('[attention-notify] client module applied — window.__attentionNotify reports state')
      },
    }
  },
})
