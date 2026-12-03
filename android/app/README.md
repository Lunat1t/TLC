# Android application module

## Overview

The `:app` Gradle module builds the Brick Studio Capacitor shell.

## Interface

- [`build.gradle`](./build.gradle) configures the Android application and its Capacitor dependencies.
- [Source tree](./src/README.md) points to the production manifest and Java package.

## Invariants

- `android.namespace` and `defaultConfig.applicationId` are both `com.tlc.robotstudio`.
- Release builds are signed only when `ANDROID_KEYSTORE_FILE` is set; CI decodes it from the `ANDROID_KEYSTORE_*` secrets. Every published APK must use that same key, or Android refuses to install it over the previous version. The owner keeps the backup copy outside the repository.
- `versionCode` comes from `ANDROID_VERSION_CODE` (CI: 100 + run number) and must grow with every published build.

## Side Effects

- Gradle applies the Google Services plugin when it can read a nonempty `google-services.json`.

## Verification

- Run `npm run android:apk` from the repository root.
