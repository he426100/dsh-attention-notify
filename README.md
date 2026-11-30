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

**While both are on, one block shows two cards.** That is deliberate during
verification: one card means the Client module did not load. Once it has loaded,
silence the Host half in the row config:

```yaml
- id: attention-notify
  config:
    notify: false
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
