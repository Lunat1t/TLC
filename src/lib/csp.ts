/**
 * Content-Security-Policy страниц. Скрипт выполняется, только если у него разовый nonce этой
 * страницы (Next.js ставит его своим скриптам сам, читая заголовок запроса); 'strict-dynamic'
 * разрешает скрипты, которые подгрузил уже разрешённый скрипт (виджет CloudPayments, чанки).
 * Внедрённый в страницу чужой скрипт без nonce браузер не выполнит.
 */
export function buildContentSecurityPolicy(options: {
  nonce: string
  supabaseUrl?: string | null
  dev?: boolean
  /** Встроенный Android WebView: Capacitor вставляет мост к Bluetooth встроенным скриптом без nonce. */
  allowInlineScripts?: boolean
}): string {
  const supabase = supabaseOrigins(options.supabaseUrl)
  const scriptSrc = options.allowInlineScripts
    ? ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'", "https://widget.cloudpayments.ru"]
    : [
        "'self'",
        `'nonce-${options.nonce}'`,
        "'strict-dynamic'",
        // Компилятор Pybricks (mpy-cross) работает на WebAssembly.
        "'wasm-unsafe-eval'",
        // Для браузеров без 'strict-dynamic'.
        "https://widget.cloudpayments.ru",
      ]
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [...scriptSrc, ...(options.dev ? ["'unsafe-eval'"] : [])],
    // Стили в атрибутах style используются по всему интерфейсу.
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", ...supabase.https],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...supabase.https, ...supabase.wss, "https://*.cloudpayments.ru"],
    "frame-src": ["https://widget.cloudpayments.ru", "https://*.cloudpayments.ru"],
    "worker-src": ["'self'", "blob:"],
    "media-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "frame-ancestors": ["'self'"],
  }
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ")
}

function supabaseOrigins(url: string | null | undefined) {
  try {
    const parsed = new URL(url || "")
    if (parsed.protocol !== "https:") return { https: [], wss: [] }
    return { https: [parsed.origin], wss: [`wss://${parsed.host}`] }
  } catch {
    return { https: [], wss: [] }
  }
}

/**
 * Встроенный Android WebView (приложение Brick Studio на Capacitor): в User-Agent есть «; wv)».
 * Capacitor вставляет в каждую страницу мост к нативным плагинам встроенным скриптом без nonce,
 * поэтому там строгая политика скриптов сломала бы Bluetooth.
 */
export function isAndroidWebView(userAgent: string | null | undefined): boolean {
  return /;\s*wv\)/.test(userAgent || "")
}

/** Случайный nonce в base64: 16 байт из криптографического генератора. */
export function createNonce(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}
