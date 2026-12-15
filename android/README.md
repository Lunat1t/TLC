# Android shell

## System Overview

The Gradle project packages Brick Studio as an Android app that loads the HTTPS URL set by the root Capacitor configuration.

## Subdirectories & System Boundaries

- [App module](./app/README.md) declares the application ID, launcher, dependencies, and native source tree.

## Global Invariants

- The app is landscape only (`sensorLandscape` in the manifest) and hides the system bars; a swipe from the edge shows them.
- The Gradle app module uses the same application ID as `capacitor.config.ts`, `com.tlc.robotstudio`.

## Global Side Effects

- The app asks for Bluetooth permissions (`BLUETOOTH_SCAN` without location, `BLUETOOTH_CONNECT`; location only on Android 11 and older) when the student connects a hub. Inside the app the editor talks to the hub through `@capacitor-community/bluetooth-le` instead of Web Bluetooth. After changing plugins run `npm run android:sync`.
- The app asks for the camera (`CAMERA`, camera features not required) when the student taps a QR button: QR sign-in on the login page and the display camera. Without the permission the WebView refuses `getUserMedia`, so QR works only in a browser.
- The app can access the network. `npm run android:apk` synchronizes Capacitor and builds the debug APK.

## System Verification

- `.github/workflows/android-apk.yml` builds the debug APK on pull requests (artifact `brick-studio-apk`) and, after a push to `main` or a manual run, publishes it as `brick-studio.apk` in the `android-latest` release; the settings page links to that file. Debug builds are signed with a per-build key, so an installed copy must be removed before installing a newer one.

- Run `npm run android:apk` from the repository root with the Android toolchain installed.
