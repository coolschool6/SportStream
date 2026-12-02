# SportStream+ functional playback audit

This is an offline operator toolkit, not a public endpoint or admin dashboard. It does not edit or deploy the website. Testing targets only the configured public production origin and uses normal channel, source, retry and backup controls. The supplied task explicitly requests Playwright and actual installed Chrome; no personal browser profile is used.

From this folder in Windows PowerShell:

    npm ci
    node node_modules/playwright/cli.js install firefox webkit

Chrome and Edge must already be installed. They are launched via Playwright channels `chrome` and `msedge`, with their actual versions recorded. Firefox and WebKit are Playwright desktop builds. Use `--headed` for a visible dedicated test browser. Headless is the default and is recorded. No recording, screenshots of broadcasts, tracing or HAR is enabled.

Inventory (all category requests are sequential, with a delay):

    node inventory.mjs --all-categories --out runs/inventory.json

Quick smoke:

    node run.mjs --mode smoke --browser chrome --inventory runs/inventory.json --channels 3 --max-sources 1 --slugs tntsports1,willow-,bein-sports --budget 300 --out runs/chrome-smoke.json

Standard bounded source audit:

    node run.mjs --mode standard --browser chrome --inventory runs/inventory.json --channels 12 --max-sources 2 --startup 45 --observe 30 --budget 1800 --gap 2000 --out runs/chrome-standard.json

Use `--slugs` with comma-separated inventoried route IDs to select a deliberate sample. Without it, the default candidate pool is readable Sports category entries and scheduled-current events. Inventory source-count hints come from formats metadata, not a verified source-list count. The normal player UI supplies verified labels/counts when opened.

Extended stability sample:

    node run.mjs --mode extended --browser chrome --inventory runs/inventory.json --channels 2 --slugs tntsports1,willow- --max-sources 1 --observe 150 --budget 600 --out runs/chrome-extended.json

Cross-browser sample (run sequentially, not in parallel):

    node run.mjs --mode smoke --browser edge --inventory runs/inventory.json --channels 3 --out runs/edge-smoke.json
    node run.mjs --mode smoke --browser firefox --inventory runs/inventory.json --channels 3 --out runs/firefox-smoke.json
    node run.mjs --mode smoke --browser webkit --inventory runs/inventory.json --channels 3 --out runs/webkit-smoke.json

Use the same `--slugs` for controlled source selection. `node batch.mjs --inventory runs/inventory.json --out runs` runs the documented Edge/Firefox/WebKit sample, a Chrome service-worker-blocked comparison, two extended samples, and one ordinary automatic-backup check, strictly sequentially. Do not run batch alongside a playback audit. A metadata-only PWA check (`--channels 0`) does not start a video.

Manual alternative-source testing is the default: the normal UI automatic-backup checkbox is unchecked so each source's result is attributable. `--automatic` leaves normal bounded backup enabled, records source changes/labels, and is reported separately from primary per-source rates. A displayed "source" can be another numbered channel, rather than a content-equivalent backup. Never infer correct match content from technical playback alone.

`--block-sw` creates an isolated browser context with service workers disabled for comparison; it does not change provider access controls. Do not interpret differences between separate runs as proof of causation without controlling provider/network state. `pwa-diagnostic.mjs <output.json>` is a separate isolated-browser offline-fallback diagnostic. It intercepts only the worker script in its private browser context, reconstructs the cached offline response, and records original versus modified outcome. It makes no production change and starts no playback.

Reports:

    node report.mjs --inventory runs/inventory.json --runs runs --out reports

Verify a completed report snapshot with `node verify-report.mjs reports`. This checks genuine frame/time evidence, denominators, duplicate IDs, completion, safe exports and workbook row counts. It writes verification.json; it does not infer a unit-test pass. Run repository unit tests separately and record their dated result as runs/unit-checks.json.

Produces `stream-audit-report.html`, `stream-audit-results.json`, `stream-audit-results.csv`, and `stream-audit-results.xlsx`. ExcelJS is used as requested. The workbook's observed results are a fixed dated audit snapshot. JSON includes safe frame/time samples; no media URL, key, license payload, authentication header or network capture is exported.

Working verification requires nonzero decoded video dimensions, increasing `requestVideoFrameCallback` presentation counters, and consecutive natural media-time progress. Startup is an upper bound to that confirmation, not exact first-pixel time. Slow-start threshold: 15 seconds. Final report instability rule: at least 3 measured stalled seconds or two stalls during observation; earlier raw verdicts remain as `recordedClassification` when reassessed. Report source rates use only the Chrome standard sample. A channel is not declared completely failed unless every displayed source was actually tested and failed. Untested alternatives remain explicitly untested/inconclusive. Upcoming/ended schedule entries are not treated as playback failures.

One simultaneous playback session is the limit. Every source/player is closed between channels and browsers/contexts are released at the end. HTTP 429 stops the run; repeated catalog 5xx or a time budget also stops further playback. A 502/403 does not establish the provider's internal root cause. No repeated attempts are made to bypass restricted streams. Use modest source/channel limits and respect provider terms and hosting bandwidth.

Physical-device/installed-PWA checks must be performed manually: actual Android Chrome, installed Android app, iPhone Safari/Home Screen, and desktop standalone installation are distinct from mobile viewport layout or desktop WebKit emulation. Do not claim those platforms passed without executing them.

The 2026-11-27 audit used all readable category metadata but a deliberately bounded playback sample. This does not certify the whole catalog, long-term uptime, source rights, or that a technically playable feed is showing the correct sporting event.

Post-audit update: automatic recovery now requires exact provider-resource and request-context equivalence; other sources remain manual. See RELIABILITY_UPDATE.md at the repository root. `investigate-categories.mjs` stops on direct or gateway-masked upstream 429. `ui-regressions.mjs` uses mocked APIs and generated canvas video, never broadcast recordings. Safe player-state and failure-category measurements are retained in current audits.

Navigation now waits for the PWA snapshot-write hydration marker before clicking ordinary controls. A navigation timeout remains INCONCLUSIVE and may receive one separately recorded UI-navigation recovery test. The marker observes only the storage key, not its value. Public catalog metadata intentionally withholds provider connection fields, so category-metadata.mjs reports those private fields as NOT TESTED on current releases.
