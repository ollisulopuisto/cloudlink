# cloudlink

Cloudflare Worker + iOS Shortcut. Share a link (e.g. an email unsubscribe link) from the share sheet. The Worker follows the redirect chain server-side using HEAD requests only and returns every hop plus the last URL it reached. Nothing is fetched with GET and nothing is submitted before you confirm in the Shortcut. The Shortcut shows the chain and opens the final URL.

Assumes the phone's blocker is DNS-based. If the final domain is itself DNS-blocked, Safari still fails to open it. A Safari content blocker is not helped.

## Safety
- HEAD only toward the target, manual redirect following. No GET or POST is ever sent to any link in the chain, so nothing is fetched with GET before your confirm. Unsubscribe pages that need a click or POST are only displayed, never submitted.
- It stops at the first hop that is not a redirect and returns that URL. If a hop answers HEAD with 405 or an error, it stops there and returns that URL, with no GET fallback.
- Limit: a tracker that redirects only on GET will not be unwrapped. You get the tracker URL itself.
- The Worker's own endpoint is called with GET by the Shortcut; that is the request to your Worker, not to the link.
- https only, no credentials or ports in the URL, no IP literals, localhost or single-label hosts, checked on every hop.
- Max 10 hops, 5 s per hop.
- Shared-secret token required. No keys in the repo.
- No logging, no storage.

## Deploy (you run this, needs your Cloudflare login)
```
npm i -g wrangler        # or npx wrangler
cd cloudlink
npm test
npx wrangler login
openssl rand -hex 24     # copy this as your token
npx wrangler secret put TOKEN   # paste token
npx wrangler deploy      # prints https://cloudlink.<account>.workers.dev
```
Test: `curl -H "x-token: TOKEN" "https://cloudlink.<account>.workers.dev/?url=https://example.com"`

## Shortcut (build in the Shortcuts app, ~2 min)
New shortcut "Unwrap link". Info (i) > Show in Share Sheet on, accept: URLs (and Text).
1. Receive URLs from Share Sheet.
2. URL Encode (Shortcut Input) .
3. Text: `https://cloudlink.<account>.workers.dev/?url=<encoded>`
4. Get Contents of URL: that Text, Method GET (this calls your Worker), Headers: `x-token` = your token.
5. Get Dictionary Value `final` from Contents.
6. Get Dictionary Value `stopped` from Contents (optional; shown if present).
7. Show Alert / Choose from Menu: title "Open this?", message = final URL. Buttons Open / Cancel.
8. Open URLs: final URL.
If `chain` has more than one hop and you want to see it, add Get Dictionary Value `chain` and Show Result before the menu.
