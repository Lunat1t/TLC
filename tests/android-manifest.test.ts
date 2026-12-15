import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const manifest = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8')

// Без CAMERA WebView отказывает getUserMedia, и QR-вход работает только в браузере.
test('Android app declares the camera permission for QR sign-in', () => {
  assert.match(manifest, /<uses-permission android:name="android\.permission\.CAMERA"\s*\/>/)
})

test('Android app does not require camera hardware', () => {
  assert.match(manifest, /<uses-feature android:name="android\.hardware\.camera" android:required="false"\s*\/>/)
})
