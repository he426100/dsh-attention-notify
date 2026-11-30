# attention-notify

Desktop notifications when a DSH session stops and waits for you — a tool asking
for permission, or the agent asking a question — plus click-to-session from the
notification card.

## Two halves, one row

| Half | What it does | Why it exists |
| --- | --- | --- |
| `client.js` | Raises the card from the page; clicking it focuses the window and opens that Session | Only the page can map a click back to a Session (`uiWorkspace.openSession`) |
| `index.js` | Raises the card from the host process through `notify-send` | Works with no page state at all; the safety net if the Client module ever fails to load |

Both listen to the same seam: the Client watches `uiSession.pendingInteractions`,
the Host watches the `approval/request` and `user-questions/request` waters with
`prepend`, and delegates with `next()` — it never answers, so it can never change a
decision.

The Host half is **off by default** (`notify: false` in this bundle's patch), so a
block shows exactly one card and that card is clickable. Turn it back on if the
Client module ever stops loading and you would rather have a card you cannot
click than none:

```yaml
- id: attention-notify
  config:
    notify: true
```

## Install

```bash
# via the plugin_manager tool:  action: install_bundle, target: <this directory>
# or in the UI: Plugins > Add plugin > pick this directory
```

A new Client module joins the page only at page boot, so **restart the app once**
after installing. Host-only edits need no restart: recompose the row
(`set_plugin` with `enabled: true`, or toggle it in Plugins).

## Verifying the Client half

After the restart, open DevTools and run:

```js
window.__attentionNotify
```

`undefined` → the module is not in the page at all. `{ applied: true, seam: true,
raised: 0, … }` → it is live; `raised` counts the cards it has shown. `seam: false`
or a `lastError` → a seam moved; the console holds the matching warning.

## Debugging a card that never appears

The card deliberately carries no `tag` and no `renotify`. Chromium turns those
into `replaces_id` / synchronous hints, and **DeepinNotifications silently drops
such a notification** — the page reports `onshow`, the log says a card was raised,
and nothing is ever drawn. Replacement is done by closing the previous card in
`client.js` instead. If a future desktop starts dropping *untagged* cards, the
console warning from `new Notification(...)` is the first place to look.

Two debug hooks hang off `window.__attentionNotify`: `sessions()` lists
`[id, title]` pairs, and `open(id)` drives the exact navigation a card click
uses, so the jump can be tested without waiting for a real block.

## Evidence

The Host half appends every raise to `~/.dsh/attention-notify.log`
(`DSH_ATTENTION_NOTIFY_LOG` overrides the path):

```
2026-11-30T06:53:36.340Z plugin loaded notify=true
2026-11-30T06:53:51.090Z raise kind=question title="需要你回答" body="…"
2026-11-30T06:54:25.864Z raise kind=approval title="需要你审批" body="bash"
```

That file separates "the plugin fired" from "the desktop swallowed it". The Client
half cannot write files; `window.__attentionNotify` is its counterpart.

## After a DSH upgrade

```bash
node check.mjs            # or: node check.mjs /path/to/@deepseek-ai/dsh
```

It reports whether `approval/request`, `user-questions/request`, and the two Client
symbols still exist in the running installation. `OK` means do nothing; `CHANGED`
means read `docs/upgrade-guide/`, retarget the half involved, recompose or restart.

`engines.dsh` is pinned to `^0.2.3-alpha.3`, so a 0.3.x installation reports the
bundle as incompatible instead of loading it silently.

## Limitations

- Linux/BSD with `notify-send` and a notification daemon. Without them the Host half
  logs a failure line and stays quiet.
- Click-to-session needs the Client module in the page; the Host card is not
  clickable.
- No notification for a turn that merely finishes: a card always means "you are
  needed".

## Publishing

`private: true` keeps a stray `npm publish` from claiming the name. Before
publishing: set `"private": false`, keep `engines.dsh` honest for the version you
tested, and remember a published bundle ships the packed `files` list, not this
checkout.
