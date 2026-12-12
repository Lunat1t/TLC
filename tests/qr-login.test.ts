import assert from 'node:assert/strict'
import test from 'node:test'
import jsQR from 'jsqr'
import QRCode from 'qrcode'
import { QR_PASSWORD_ALPHABET, QR_PASSWORD_LENGTH, generateQrPassword } from '../src/lib/qr-login-server.ts'
import { buildQrPayload, parseQrPayload } from '../src/lib/qr-login.ts'

test('код собирается и читается обратно', () => {
  const payload = buildQrPayload({ login: 'Alua_Serik', password: 'K7MQ2RT9XW4B' })
  assert.equal(payload, 'BSQR1|Alua_Serik|K7MQ2RT9XW4B')
  assert.deepEqual(parseQrPayload(payload), { login: 'Alua_Serik', password: 'K7MQ2RT9XW4B' })
  assert.deepEqual(parseQrPayload(`  ${payload}\n`), { login: 'Alua_Serik', password: 'K7MQ2RT9XW4B' })
})

test('чужие и испорченные коды не принимаются', () => {
  for (const text of ['', 'hello', 'BSQR2|a|b', 'BSQR1|Alua|short', 'BSQR1|1abc|K7MQ2RT9XW4B', 'BSQR1|Alua|K7MQ 2RT9XW4B', 'BSQR1|Alua|K7MQ2RT9XW4B|x', 'https://example.com/?BSQR1|Alua|K7MQ2RT9XW4B']) {
    assert.equal(parseQrPayload(text), null, text)
  }
  assert.throws(() => buildQrPayload({ login: 'Алуа', password: 'K7MQ2RT9XW4B' }))
  assert.throws(() => buildQrPayload({ login: 'Alua', password: 'коротко' }))
})

test('пароль для карточки длинный и без похожих знаков', () => {
  const seen = new Set<string>()
  for (let i = 0; i < 200; i += 1) {
    const password = generateQrPassword()
    assert.equal(password.length, QR_PASSWORD_LENGTH)
    for (const char of password) assert.ok(QR_PASSWORD_ALPHABET.includes(char), char)
    seen.add(password)
  }
  assert.equal(seen.size, 200)
  assert.ok(!/[01OIL]/.test(QR_PASSWORD_ALPHABET))
})

/** Рисует QR как картинку RGBA: с белой рамкой и масштабом, как её видит камера. */
function render(payload: string, mirrored: boolean) {
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' })
  const size = qr.modules.size
  const scale = 6
  const margin = 4
  const side = (size + margin * 2) * scale
  const data = new Uint8ClampedArray(side * side * 4).fill(255)
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const col = Math.floor(x / scale) - margin
      const row = Math.floor(y / scale) - margin
      if (col < 0 || row < 0 || col >= size || row >= size || !qr.modules.get(row, col)) continue
      const targetX = mirrored ? side - 1 - x : x
      const i = (y * side + targetX) * 4
      data[i] = data[i + 1] = data[i + 2] = 0
    }
  }
  return { data, side }
}

test('сканер читает код с карточки, в том числе зеркальный', () => {
  const payload = buildQrPayload({ login: 'Alua_Serik', password: 'K7MQ2RT9XW4B' })
  const plain = render(payload, false)
  assert.equal(jsQR(plain.data, plain.side, plain.side)?.data, payload)

  // Фронтальные камеры отдают кадр зеркальным: читалка понимает и такой.
  const flipped = render(payload, true)
  assert.equal(jsQR(flipped.data, flipped.side, flipped.side)?.data, payload)
})
