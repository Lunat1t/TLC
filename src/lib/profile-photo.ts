/** Предел длины, который принимает настройка рабочего места (см. workspace-settings.ts). */
export const PROFILE_PHOTO_MAX_CHARS = 150_000
const MAX_SOURCE_BYTES = 8_000_000

/** Квадратный JPEG из выбранной картинки: центр кадра, до 256 px, качество снижается, пока не влезет в предел. */
export async function squareProfilePhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Нужна картинка: JPG, PNG или WebP.")
  if (file.size > MAX_SOURCE_BYTES) throw new Error("Картинка слишком большая. Выберите файл поменьше.")
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error("Не удалось открыть картинку. Попробуйте другую.")
  }
  try {
    const side = Math.min(bitmap.width, bitmap.height)
    for (const [size, quality] of [[256, 0.85], [256, 0.7], [192, 0.7], [128, 0.7]] as const) {
      const canvas = document.createElement("canvas")
      canvas.width = size
      canvas.height = size
      const context = canvas.getContext("2d")
      if (!context) break
      context.fillStyle = "#ffffff"
      context.fillRect(0, 0, size, size)
      context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size)
      const url = canvas.toDataURL("image/jpeg", quality)
      if (url.length <= PROFILE_PHOTO_MAX_CHARS) return url
    }
  } finally {
    bitmap.close()
  }
  throw new Error("Не удалось уменьшить картинку. Попробуйте другую.")
}
