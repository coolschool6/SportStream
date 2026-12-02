SportStream+ for Android — version 1.0.0

Install
1. Transfer SportStreamPlus-1.0.0.apk to your Android phone and open it.
2. If Android asks, allow installation from the particular browser or Files app you used.
3. Install and open SportStream+. Keep Chrome (or another compatible Trusted Web Activity browser) updated.

Requirements
Android 7.0 or newer. An internet connection is required for live video.
The app opens https://sportstream.israel0909.chatgpt.site using the browser's playback engine.
When Android verifies the app-to-site association, it opens without a browser address bar.
If the browser does not support or cannot verify Trusted Web Activities, it falls back to a browser Custom Tab.

Website updates
The app uses the live website, including its current 15-second reserve target, team follows and offline listings.
Future website/player changes appear without reinstalling this APK after the current page is reloaded.
This does not record matches or download live video. Provider availability and playback restrictions remain in effect.
The Android package introduces no accounts, subscriptions, payments or database.

Build and signing
Package: app.sportstream.plus
Version name: 1.0.0; version code: 1
Minimum Android SDK: 24; target/compile SDK: 36
Generated with Google's Bubblewrap 1.28.1 / Android Browser Helper 2.8.0.
Built with JDK 17, Android Gradle Plugin 8.9.1, Gradle 8.14.8 and Android Build Tools 35.0.0.
It contains no architecture-specific native library and uses the existing SportStream+ icon.

The source ZIP contains the Android Gradle project, public certificate and assetlinks.json.
Build an unsigned release with JDK 17 and Android SDK 36: gradlew.bat assembleRelease --no-daemon --max-workers=1.
Then align/sign the APK with Android Build Tools. Configure local.properties for your SDK, or use ANDROID_HOME.
For updates that install over this release, keep the original signing key and increase versionCode.
The signing key and credentials are retained privately under work/sportstream-android/.signing on this computer.
They are deliberately excluded from the source ZIP and APK. Back up that private folder securely.
Do not publish that folder or commit it to a source repository.
