/**
 * attention-notify — Host side.
 *
 * DSH raises two waters for a request that needs a human: `approval/request`
 * (a tool wants a one-shot permission decision) and `user-questions/request`
 * (the agent asks a question and waits). This plugin listens to both with
 * `prepend: true`, so it sits ahead of the terminal answerer, raises a desktop
 * notification through the host process, and immediately delegates with
 * `next()`. It never answers a request, so it cannot change any decision.
 *
 * Notifying from the host — rather than from the page — means the card appears
 * whether or not the window is focused, minimized, or even open.
 */
import { execFile } from 'node:child_process'
import { appendFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** Append-only evidence: what this plugin raised, and when. */
const LOG_PATH = process.env.DSH_ATTENTION_NOTIFY_LOG ?? join(homedir(), '.dsh', 'attention-notify.log')
/** Longest body a notification banner shows without truncating it itself. */
const MAX_BODY = 200

const CHINESE = /^zh/i.test(process.env.LC_ALL ?? process.env.LANG ?? '')

function log(line) {
  try {
    mkdirSync(dirname(LOG_PATH), { recursive: true })
    appendFileSync(LOG_PATH, `${new Date().toISOString()} ${line}\n`)
  } catch {
    // Evidence is best-effort: a failing log must never disturb a request.
  }
}

function clip(text) {
  const oneLine = String(text).replace(/\s+/g, ' ').trim()
  if (oneLine === '') return ''
  return oneLine.length > MAX_BODY ? `${oneLine.slice(0, MAX_BODY - 1)}…` : oneLine
}

/** Raise one desktop notification; failures land in the log, never in the caller. */
function notify(title, body, kind) {
  log(`raise kind=${kind} title=${JSON.stringify(title)} body=${JSON.stringify(body)}`)
  execFile('notify-send', [
    '--app-name', 'DeepSeek Harness',
    '--icon', 'dialog-information',
    '--urgency', 'normal',
    '--expire-time', '12000',
    title,
    body,
  ], { timeout: 5_000 }, (error) => {
    if (error !== null) log(`notify-send failed kind=${kind}: ${error.message}`)
  })
}

export function apply(ctx, config = {}) {
  // The Client half can open a Session on click; this Host half cannot. Keep both
  // enabled while the Client module is being verified, then silence this one with
  // `config: { notify: false }` in the row so a block never shows two cards.
  const notifyEnabled = config.notify !== false
  log(`plugin loaded notify=${notifyEnabled}`)
  if (!notifyEnabled) return

  ctx.on('approval/request', (request, next) => {
    try {
      const detail = [request.toolName, request.displayReason ?? request.reason]
        .filter(part => typeof part === 'string' && part.trim() !== '')
        .join(' — ')
      notify(CHINESE ? '需要你审批' : 'Approval needed', clip(detail) || (CHINESE ? '有工具在等你授权' : 'A tool is waiting for your decision'), 'approval')
    } catch (error) {
      log(`approval handler failed: ${error?.message ?? String(error)}`)
    }
    return next()
  }, { prepend: true })

  ctx.on('user-questions/request', (request, next) => {
    try {
      const first = Array.isArray(request.questions) ? request.questions[0] : undefined
      const text = typeof first?.question === 'string' ? first.question : ''
      notify(CHINESE ? '需要你回答' : 'Question waiting', clip(text) || (CHINESE ? '有提问在等你回答' : 'The agent is waiting for your answer'), 'question')
    } catch (error) {
      log(`question handler failed: ${error?.message ?? String(error)}`)
    }
    return next()
  }, { prepend: true })
}
