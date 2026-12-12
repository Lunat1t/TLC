import { randomInt } from "node:crypto"

/** Без 0, O, 1, I, L: пароль читается и с бумаги. 32 знака по 12 символов дают 60 бит. */
export const QR_PASSWORD_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
export const QR_PASSWORD_LENGTH = 12

export function generateQrPassword(length = QR_PASSWORD_LENGTH): string {
  let out = ""
  for (let i = 0; i < length; i += 1) out += QR_PASSWORD_ALPHABET[randomInt(QR_PASSWORD_ALPHABET.length)]
  return out
}
