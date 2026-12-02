# Validation record

Test date: 2026-11-26 America/Port_of_Spain.

PASS: TypeScript compilation; five core tests (backup attempt bound, encrypted session tamper/expiry, blocked unsafe URL shapes, HLS rewrite, XML-safe DASH rewrite).
PASS: Browser search reduced results to the matching New Zealand event; save/favorites UI worked and local saved state survived reload.
PASS: document content stayed within viewport at 375, 768, 1024 and 1440 pixels. Phone screenshot showed touch navigation and stacked event feature.
PASS: Willow and TNT feeds decoded actual cricket video; readyState=4, paused=false, no media error, advancing currentTime. Willow 1280x720; TNT 1024x576. This is a sample, not catalog-wide reliability measurement.
PASS: Fixed Shaka 5 audio/subtitle method incompatibility found during browser test. Uses installed API getAudioTracks/selectAudioTrack and selectTextTrack(null).

## UI audit

PASS color/type: no purple/indigo, gradient text or decorative gradients; APK-derived orange accent on charcoal; Bricolage Grotesque display with 500/600/700 and Arial body. CSS evidence app/globals.css. Muted #a8b4c5 over #162033 has >7:1 contrast; white over dark surfaces exceeds 4.5:1; dark text over orange exceeds 4.5:1.
PASS layout: large feature, dense match rows, separate channel grid; full-width header/footer, varied content widths/radius scale. app/globals.css and responsive screenshots.
PASS components: no scaling hovers, glass or emoji icons; authored SVG icons app/icons.tsx.
PASS copy: actionable Watch/Refresh/Retry labels; no placeholder matches/viewer counts. Counts and event names from catalog. Schedule inference explicitly identified. NO-PROOF: unknown score and global reliability omitted.
N-A sample labeling: production uses remote catalog, no demo matches.
PASS P0 landmarks: main/header/nav/footer and html lang=en in app/layout.tsx and app/sports-app.tsx.
PASS P0 controls: button/a controls, native selects/date fields; no click-only div/span controls.
PASS P0 overlays: native dialog with Escape closure in app/player.tsx. Mobile menu is in-flow navigation, not an overlay.
N-A P0 custom inputs: native controls used; selects labelled.
PASS P0 labels: icon controls have accessible labels. app/player.tsx, app/sports-app.tsx.
PASS P0 secrets/injection: server bindings in lib/runtime.ts; no hardcoded provider keys in client; normal runtime license exchange for DRM. React text rendering; no imported HTML execution. .dev.vars excluded.
PASS P0 fetching: initial catalog in server component app/page.tsx, server cache/dedup in lib/cricfy.ts. User-requested channel/player fetches are deferred to selection.
PASS HIGH images alt, focus-visible styles, labels, text state indicators: app/sports-app.tsx, app/player.tsx, app/globals.css.
N-A HIGH form validation: no submitted user-entry forms; search/filter fields only.
PASS motion: reduced-motion rule and brief color/border transitions, no spatial animation. app/globals.css.
PASS gestalt: no blocking P0 identified. Brand-specific match/source browsing and orange playback identity.
UNVERIFIED: assistive-technology user testing, all real mobile browsers, entire source catalog, long-duration availability, casting, hosting load limits. No perfect accessibility or uptime claim.


## PWA-only upgrade validation — 27 November 2026

PASS: eleven tests including original five and six PWA checks. tests/pwa.test.mjs validates real PNG dimensions/manifest identity, text-only snapshot exclusion of credentials/URLs, protected/media/range/cross-origin bypass, simulated offline navigation with watch query, app-scoped cache cleanup, explicit update activation, and static caching.
PASS: production build and TypeScript. No change to lib/cricfy.ts, resolver APIs or app/player.tsx in this upgrade.
PASS browser: production-style Wrangler preview served manifest/icons/offline shell successfully; UI displayed Offline access ready (service worker active). Browser-specific install instructions opened and Escape closed the native dialog. No warning/error logs observed in that preview.
UNVERIFIED browser offline reload: in-app browser replaced failed navigation with its own network error/URL policy; regular Chrome fallback attempt was stopped by Computer Use because it could not establish the browser URL confidently. No further UI automation attempted. Automated worker harness successfully tested network-failure fallback, but this is not a claim of actual device offline launch.
UNVERIFIED: actual Android/iOS/desktop installation, standalone app launch, upgrade across two real production service-worker versions, full device matrix. No device-install success claim made.

PWA UI audit extension (baseline audit above still applies):
PASS color/contrast: existing orange/charcoal; #ffb28f link and #a8b4c5 text on #0d1117; offline #b6c1cf on #0d1117. No purple, gradients, hover scaling, glass or emoji added. Existing display font unchanged; offline shell uses local Arial without external font dependency.
PASS layout/radius: compact sidebar installation section; existing main/full-width header preserved; native instruction dialog 480px maximum with viewport-safe width, 6px buttons and 12px dialog. No new repeated feature grids.
PASS copy/proof: actual offline readiness only after serviceWorker.ready; saved snapshot timestamp explicitly not live; no sample/fake content. Sample content N-A.
PASS P0 landmarks/controls: existing main/nav/header/footer/lang preserved; offline page has same semantic landmarks. Buttons and anchors are native.
PASS P0 overlay: labelled native dialog, Escape verified.
N-A P0 custom inputs: offline search uses labelled native input.
PASS P0 icon labels: no new icon-only buttons; decorative icon alt is empty.
PASS P0 secrets/injection: explicit text snapshot whitelist, textContent DOM rendering, no innerHTML. No new client credentials.
PASS P0 fetching: server initial catalog unchanged; PWA only persists supplied display data and registers worker, no additional provider-fetch waterfall.
PASS HIGH labels/focus/images/state: native labelled offline search, visible outline, image alt, text offline/update/readiness states; instructions/dialog accessible name.
N-A HIGH validation: no submitted form added.
PASS motion: no PWA animation; existing reduced-motion rule preserved. No new spatial motion.
PASS gestalt: no blocking P0 found in added implementation. Existing sports-specific branding preserved.


Logo integration audit: existing colour/type/layout/control/fetching/security audit above remains applicable. Header/footer/offline branding now uses optimized logo images with alt text and constrained dimensions; native home links retain accessible names. PWA manifest icon dimensions are covered by existing manifest tests. No motion, forms, overlays, provider or player logic changed (new validation N-A). Image colours derive from approved SportStream+ artwork; no new UI gradients or colours added. Maskable icon adds padding around the emblem. Browser visual verification and actual OS icon refresh are reported separately; no installation-success claim.

PASS logo browser verification: production-style preview displayed the new horizontal logo, loaded at 240x50 in the header. Phone viewport 375px had document content width 360px (no horizontal overflow). Offline-page logo loaded successfully with an accessible SportStream+ name. Build, TypeScript and all eleven existing tests passed. Actual OS home-screen icon replacement remains UNVERIFIED.


## Team follows upgrade — 27 November 2026

PASS: TypeScript, production build, 15 automated tests. Four additional tests verify home/away/known alias matches, rejection of partial/cross-sport/women/youth matches, validated storage roundtrip/deduplication, and keeping followed teams when fixtures disappear. Tests use isolated labelled source fixtures, not fabricated production matches.
PASS browser: production-style preview allowed following Manchester United, reload retained My teams 1 and Following state, unfollow and manual Man Utd follow normalized to Manchester United, Favourites exposed team/View matches, and blank form submit displayed accessible validation. No console warn/error observed. Overflow checks: document widths 360/753/1009/1425 at viewports 375/768/1024/1440. Local built preview had no provider bindings, so actual catalog-backed match rendering is checked separately on hosted release.
PASS scope: no new data provider, account, database, notification permission or recording introduced; existing player/resolver untouched. PWA version bumped for the client update.

UI/React audit extension (baseline audits continue to apply):
PASS colour/type: existing contrast-verified charcoal/orange/text colours and fonts; no gradients/Inter/Geist substitution. Team status/selected states also have text/aria-pressed.
PASS layout: followed-team chips, discovery list, distinct fixture rows, viewport-constrained inputs; no repeating three-column feature grids. Existing radius scale and full-width shell retained.
PASS components/motion: native buttons/labels/select/input, authored shield SVG; no emoji, glass, hover scaling or new animation. Existing reduced-motion behavior retained.
PASS copy/proof: only actual catalog matches are rendered; full-season limitation and schedule-derived state explicit. Counts derive from current data. N-A sample labelling: no production sample fixtures.
PASS P0 landmarks: existing single main, header, footer, navigation and html lang unchanged.
PASS P0 controls: native button/form controls; no click-only div/span.
N-A P0 new overlay/custom combobox: none added. Existing native player/install dialogs unchanged.
PASS P0 icon labels: team icon is decorative SVG inside labelled buttons; no unnamed controls added.
PASS P0 secrets/injection: validated text records only; React escapes team text, no HTML injection or provider credentials in follows.
PASS P0 fetching: already-loaded server catalog reused with memoized discovery; no new request waterfalls or per-team fetches.
PASS HIGH alt/focus/labels: no new images; visible inherited focus styles, labelled Team name/Sport fields. Invalid form exposes aria-invalid, error description and role=alert (browser tested). Colour is not sole state.
PASS React: bounded primitive identity/storage model; stable team IDs and event slugs; no dependencies added; storage reads deferred to effect for SSR; cross-tab listener removed on cleanup.
PASS gestalt: no blocking P0/HIGH identified. Existing custom brand preserved.
UNVERIFIED: every possible provider naming alias, full-season fixture completeness, all physical PWA devices, storage-quota failure in a real browser. No claim of automatic cross-device sync.
