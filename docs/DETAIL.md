Sends a desktop notification when a session stops and waits for you, and opens
that session when you click the card.

## What triggers a notification

- A tool waiting for a permission decision.
- A question addressed to you, including a plan review.

## Two ways the card is raised

When the page is alive, the Client module raises the card, and a click focuses the
window and opens the session. The Host half can raise the same card from the host
process instead — usable with no page state, but not clickable — and is off by
default so a block never shows two cards.

## Limitations

- Linux/BSD with `notify-send` and a notification daemon for the Host half.
- A new Client module joins the page only at page boot: restart the app once after
  installing.
- If a future DSH release renames a seam, that half logs one warning and stops
  notifying instead of failing the request. Run `node check.mjs` after an upgrade.
