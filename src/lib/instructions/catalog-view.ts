/**
 * Что видит человек на странице каталога.
 * preview — не вошёл или вошёл без подписки (тариф Free): названия, номера и обложки, но не чтение и скачивание PDF;
 * full — есть подписка или код школы: каталог целиком.
 */
export type CatalogView = "preview" | "full"

export function catalogView(userId: string | null | undefined, canAccessLearning: boolean): CatalogView {
  return userId && canAccessLearning ? "full" : "preview"
}
