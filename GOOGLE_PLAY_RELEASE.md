# Publishing Sehati to Google Play (Without Android Studio)

Sehati is fully configured so you can produce a Google Play **Android App Bundle (`.aab`)** without opening Android Studio.

## Option 1: Fastest — Browser-Based Package via PWABuilder (Zero SDK Tools Required)

Sehati now includes full PWA compliance (`manifest.webmanifest`, `192x192` / `512x512` / `maskable` icons, Service Worker offline support, and `/.well-known/assetlinks.json` Digital Asset Links).

1. **Deploy the app publicly** (using the **Deploy to Cloud Run** button in AI Studio — do **not** use the `ais-pre-*` preview URL in PWABuilder, because the preview proxy requires Google cookie authentication and redirects crawlers to `/__cookie_check.html`).
2. Open **[PWABuilder](https://www.pwabuilder.com/)** in your browser and enter your public `*.run.app` deployed URL.
3. Click **Package for stores -> Android -> Generate Package** (PWABuilder automatically creates the signed `.aab` bundle and gives you your signing key SHA-256 fingerprint).
4. Set `ANDROID_SHA256_FINGERPRINT` in your server environment variables to that SHA-256 fingerprint (and optionally `ANDROID_PACKAGE_NAME=iq.sehati.app`) so `/.well-known/assetlinks.json` verifies your app cleanly with no browser bar.
5. Upload the downloaded `.aab` directly in **Google Play Console**.

## Option 2: Automated Cloud Native Capacitor `.aab` via GitHub Actions

If you want a standalone native Capacitor `.aab` built directly from `android/` without installing Android Studio locally:

1. Push this repository to GitHub.
2. In your GitHub repository **Settings -> Secrets and variables -> Actions**, add your upload keystore secrets:
   - `ANDROID_KEYSTORE_BASE64` (base64-encoded `.jks` keystore)
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
   - Optional variable `VITE_API_BASE_URL` pointing to your live backend `/api/v1` endpoint.
3. Open **Actions -> Build Google Play AAB -> Run workflow**.
4. Download the `sehati-google-play-aab` artifact (`.aab`) and upload it directly to **Google Play Console**.
