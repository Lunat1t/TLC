/**
 * QR-вход. В коде лежит строка `BSQR1|логин|пароль`: ученик показывает карточку камере,
 * страница входа читает строку и входит как по обычной форме. Пароль выдаёт преподаватель
 * и может выдать новый, тогда старый перестаёт работать.
 */
export const QR_PREFIX = "BSQR1"

const LOGIN_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/
const PASSWORD_PATTERN = /^[A-Za-z0-9]{8,72}$/

export interface QrCredentials {
  login: string
  password: string
}

export function buildQrPayload({ login, password }: QrCredentials): string {
  if (!LOGIN_PATTERN.test(login) || !PASSWORD_PATTERN.test(password)) {
    throw new Error("Логин или пароль не подходят для QR-кода.")
  }
  return `${QR_PREFIX}|${login}|${password}`
}

/** Возвращает логин и пароль или null, если это не код Brick Studio. */
export function parseQrPayload(text: string): QrCredentials | null {
  const parts = String(text ?? "").trim().split("|")
  if (parts.length !== 3 || parts[0] !== QR_PREFIX) return null
  const [, login, password] = parts
  if (!LOGIN_PATTERN.test(login) || !PASSWORD_PATTERN.test(password)) return null
  return { login, password }
}
