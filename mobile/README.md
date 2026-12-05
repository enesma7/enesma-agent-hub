# ENESMA Agent Hub for iPhone and Android

The apps are a native shell around the live Hub at `https://agent.enesmarealty.com`. Bundle id and application id: `com.enesmarealty.agenthub`. Display name: **ENESMA Agent Hub**.

## Why Capacitor

The Hub, Transaction Center, E-Sign, calculators, profile, and Connections are one signed-in website. Rebuilding that in Swift and Kotlin would ship a second product that goes stale every time the site changes. Capacitor keeps a single WebView on `agent.enesmarealty.com`, so the existing `enesma_sso` cookie (`Domain=.enesmarealty.com`) still signs the agent into Transaction Center and E-Sign.

The binary is not a bare browser window. The native shell adds:

- A tab bar: Home, Transactions, E-Sign, Calculators, Profile
- Face ID, Touch ID, or fingerprint unlock for a saved session (Keychain / Android keystore)
- A full-screen offline state
- The system share sheet
- Camera, photos, and files for profile photos
- Google sign-in in the system browser (Custom Tabs on Android, `ASWebAuthenticationSession` on iOS), then a return into the signed-in WebView
- Drive, Docs, YouTube, tutorials, and the shop in the system browser
- Push registration code that stays off until a server action exists

Nothing in the Hub is bundled into the app. The local page is only the launch logo. Private content loads after sign-in, the same way the website works.

## Google sign-in

Google rejects OAuth inside an embedded WebView. Connect Google opens `https://agent.enesmarealty.com/mobile/oauth-start.html`, which only redirects to `accounts.google.com`. When Google sends the agent back to the Hub, `mobile-oauth.js` hands the code to `enesmahub://oauth` and the app loads that return inside the signed-in WebView. A normal browser sign-in does not set the handoff flag, so the website path is unchanged.

## Build on a laptop

Node 24, JDK 21, Android SDK platform 37 (the package is `platforms;android-37.0`; symlink it to `platforms/android-37`), and Xcode 16 or newer.

```bash
cd mobile
npm ci
npx cap sync
cd android && ./gradlew :app:assembleDebug
```

iOS, from `mobile/ios/App` on a Mac:

```bash
xcodebuild -project App.xcodeproj -scheme App -destination 'platform=iOS Simulator,name=iPhone 16' build
```

## Release signing

No keystore, certificate, or password is in git. Android release reads Gradle properties or environment variables:

| Name | GitHub secret |
|---|---|
| `RELEASE_STORE_FILE` | `ANDROID_KEYSTORE_BASE64` (the workflow writes the decoded file) |
| `RELEASE_STORE_PASSWORD` | `ANDROID_KEYSTORE_PASSWORD` |
| `RELEASE_KEY_ALIAS` | `ANDROID_KEY_ALIAS` |
| `RELEASE_KEY_PASSWORD` | `ANDROID_KEY_PASSWORD` |

Create the upload key once and keep it. Play App Signing holds the app key. If these secrets are missing, CI signs the AAB with a throwaway key so the build stays green. That AAB cannot be uploaded to Play.

iOS CI builds an unsigned simulator app. Store signing waits on Apple Developer enrollment. When the team exists, add:

| GitHub secret | What it is |
|---|---|
| `APPLE_TEAM_ID` | Membership team id |
| `APPSTORE_API_KEY_ID` | App Store Connect API key id |
| `APPSTORE_API_ISSUER_ID` | Issuer id |
| `APPSTORE_API_PRIVATE_KEY` | Contents of the `.p8` key |

Push stays off (`HubPush.ENABLED` on Android, no `aps-environment` entitlement on the simulator build). To turn it on later: add `google-services.json` (not committed) for Android, set `HubPush.ENABLED`, and add an `aps-environment` entitlement plus an APNs key for iOS. The device token is stored on the phone only until an Apps Script action exists to receive it.

## CI

`.github/workflows/mobile.yml` builds the debug APK, the release AAB, and the iOS simulator app. It does not upload to either store.

## Store submission

Do this by hand. The workflow never submits.

### Google Play (account is active)

1. Create the app `ENESMA Agent Hub`, package `com.enesmarealty.agenthub`, default language English, type App, free.
2. Category: Business. Store listing copy and sizes are in `store/LISTING.md`.
3. Privacy policy: `https://agent.enesmarealty.com/privacy.html` (live after this branch is on `main`).
4. Data safety: answer from `store/LISTING.md`.
5. Create the upload keystore, add the four Android secrets above, and re-run the mobile workflow (or `./gradlew :app:bundleRelease` with those properties).
6. Play Console → Test and release → Internal testing → upload `app-release.aab`.
7. Add the agent testers. Do not roll out to production from this repo.

### App Store (after enrollment is approved)

1. Enroll the ENESMA team. Note the team id.
2. App Store Connect → New App → iOS, name ENESMA Agent Hub, bundle id `com.enesmarealty.agenthub`, SKU `enesma-agent-hub`.
3. Category: Business. Privacy policy URL: `https://agent.enesmarealty.com/privacy.html`.
4. App Privacy answers are in `store/LISTING.md`.
5. Create an App Store Connect API key and add the four Apple secrets above.
6. Archive a signed build in Xcode (or a later workflow) with the distribution certificate. Upload with Xcode or `xcrun altool` / the App Store Connect API. Do not upload until enrollment is approved. TestFlight comes after that upload.
7. Screenshots: iPhone 6.9" (1320×2868) and 6.5" (1284×2778). The app is iPhone only.

Export compliance: the app only uses HTTPS, so it is exempt from extra encryption paperwork (`ITSAppUsesNonExemptEncryption` is false).
