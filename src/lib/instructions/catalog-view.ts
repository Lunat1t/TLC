/**
 * Что видит человек на странице каталога.
 * login — не вошёл: просим войти или зарегистрироваться;
 * preview — вошёл без подписки (тариф Free): названия, номера и обложки, но не чтение и скачивание PDF;
 * full — есть подписка или код школы: каталог целиком.
 */
export type CatalogView = "login" | "preview" | "full"

export function catalogView(userId: string | null | undefined, canAccessLearning: boolean): CatalogView {
  if (!userId) return "login"
  return canAccessLearning ? "full" : "preview"
}
