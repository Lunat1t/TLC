# Brick Studio Android activity

## Overview

The Android launcher opens the Capacitor bridge for Brick Studio.

## Interface

- [`MainActivity`](./MainActivity.java) is the Java activity registered as `.MainActivity` in the production manifest. It registers the local `Ev3Serial` plugin and hides the system bars.
- [`Ev3SerialPlugin`](./Ev3SerialPlugin.java) is the Capacitor plugin `Ev3Serial`: Bluetooth Classic (SPP) bytes for LEGO EV3 with stock firmware. Methods `pickDevice()` → `{address, name}`, `connect({address})`, `write({data})` (base64), `disconnect()`; events `data` (`{data}` base64) and `disconnected`. The site builds EV3 direct commands in `src/lib/ev3-direct.ts`.

## Invariants

- `MainActivity` extends Capacitor's `BridgeActivity`; local plugins are registered before `super.onCreate`.
- `Ev3SerialPlugin` lists only bonded devices: the EV3 is paired once in Android settings (PIN 1234).

## Side Effects

- The class inherits activity lifecycle behavior from `BridgeActivity`.

## Verification

- Run `npm run android:apk` from the repository root.
