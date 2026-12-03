# SportStream+

Production: https://sportstreamfc.vercel.app

Sports streaming website/PWA with an Android Trusted Web Activity wrapper. React 19, Next.js 16, TypeScript and Shaka Player. No accounts, subscriptions, payments, admin dashboard or mandatory database.

## Run locally

Use Node.js 22.13+ (Vercel target: Node 26). Run npm ci, copy .env.example to .env.local, and fill the authorized provider configuration. Then run npm run dev. Never commit .env.local or a signing key.

## Deploy to Vercel

Import this repository into the intended Hobby team, choose Next.js, and keep the repository-root directory. The checked-in vercel.json supplies npm ci and npm run build. The deployed Vercel app reads catalogs and sends browser API calls to the existing first-party Cloudflare/Sites backend at https://sportstream.israel0909.chatgpt.site. Provider configuration stays server-side. The retained direct Node API implementation uses the variables in .env.example when deployed independently; never prefix them with NEXT_PUBLIC_. Pushes to main can automatically deploy production once the Git integration is linked. No paid resources are required or activated by this project.

Direct provider requests from Vercel timed out during verification while the existing backend returned a valid catalog. The deployed frontend therefore calls the fixed first-party backend directly from the browser, without credentials, using exact-origin CORS for the four owned production/main aliases. Server-rendered catalog fetching has a short timeout; a failed initial load revalidates from the browser. Legacy relative API requests redirect to the same fixed backend with HTTP 307. The existing backend continues enforcing hostname checks, signed sessions, license handling and source restrictions. Live manifests are no-store; segment responses preserve Range metadata. Vercel limits and provider availability still apply.

## Tests

npm run typecheck

Install the operator audit dependencies with npm ci --prefix scripts/stream-audit, then npm test. Browser regressions use installed Chrome and generated/local fixtures. Live audits must remain sequential, bounded and stop on provider rate limits; they are not run automatically during deployment. See RELIABILITY_UPDATE.md for the measured buffering limitations.

## Android

The android/ directory contains the unsigned Gradle source and public signing certificate/website association, with private signing material excluded. See android/README.txt. The currently distributed APK still launches https://sportstream.israel0909.chatgpt.site; deploying another website does not change an already installed APK's native launch URL. Both sites can coexist. Repointing the Android app to a Vercel domain requires a new signed APK version using the retained private signing key.

## Source

This snapshot includes the playlist-cache, conservative-bandwidth, match-list resilience and manual event-source selection updates, plus a Vercel/Node adapter. The existing Cloudflare/Sites deployment remains independent and running. Legacy Worker build tooling is retained for reference and is not used by Vercel. Provider secrets, original recovered APK/decompiled code, recordings and private signing keys are not included.
