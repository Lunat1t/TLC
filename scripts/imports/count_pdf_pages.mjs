#!/usr/bin/env node
/**
 * Считает страницы PDF из Google Drive, не скачивая файлы целиком: PDF.js читает только
 * конец файла и дерево страниц запросами по диапазону байт (~1 МБ на файл).
 *
 * Вход: JSON [{"s": "slug", "f": "<Drive file id>", "z": <размер в байтах>}, ...]. Список можно получить запросом
 *   select jsonb_agg(jsonb_build_object('s', i.slug, 'f', a.source_file_id, 'z', a.byte_size))
 *   from public.instructions i join public.instruction_assets a
 *     on a.instruction_id = i.id and a.kind = 'document' and a.is_current and a.source_file_id is not null
 *   where i.status = 'published' and a.page_count is null;
 * Выход: JSON {"slug": страниц}. Уже посчитанные в выходном файле slug пропускаются, запуск можно повторять.
 *
 * Запуск: NODE_USE_ENV_PROXY=1 node scripts/imports/count_pdf_pages.mjs list.json pages.json [потоков, по умолчанию 16]
 * Файлы на Drive должны быть открыты «по ссылке». NODE_USE_ENV_PROXY нужен только за прокси.
 */
import fs from "node:fs"
import { PDFDataRangeTransport, getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"

const [listPath, outPath, concurrencyArg] = process.argv.slice(2)
if (!listPath || !outPath) {
  console.error("Использование: node scripts/imports/count_pdf_pages.mjs list.json pages.json [потоков]")
  process.exit(2)
}

const items = JSON.parse(fs.readFileSync(listPath, "utf8"))
const result = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, "utf8")) : {}
const errors = {}

async function fetchRange(id, begin, endInclusive, attempt = 0) {
  const url = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`
  try {
    const response = await fetch(url, { headers: { Range: `bytes=${begin}-${endInclusive}` }, signal: AbortSignal.timeout(60_000) })
    if (response.status === 429 || response.status >= 500) throw new Error(`http ${response.status}`)
    if (response.status !== 206) throw new Error(`ожидался ответ 206, пришёл ${response.status}`)
    return new Uint8Array(await response.arrayBuffer())
  } catch (error) {
    if (attempt >= 5) throw error
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt + Math.random() * 500))
    return fetchRange(id, begin, endInclusive, attempt + 1)
  }
}

class DriveTransport extends PDFDataRangeTransport {
  constructor(length, initialData, id) {
    super(length, initialData)
    this.id = id
  }
  requestDataRange(begin, end) {
    fetchRange(this.id, begin, end - 1).then((chunk) => this.onDataRange(begin, chunk), () => {})
  }
}

async function countPages({ f, z }) {
  const first = await fetchRange(f, 0, Math.min(z, 65_536) - 1)
  const task = getDocument({ range: new DriveTransport(z, first, f), length: z, disableAutoFetch: true, disableStream: true, verbosity: 0 })
  try {
    const document = await Promise.race([
      task.promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error("PDF не открылся за 90 секунд")), 90_000)),
    ])
    return document.numPages
  } finally {
    await task.destroy().catch(() => {})
  }
}

const queue = items.filter((item) => !(item.s in result))
let done = 0
async function worker() {
  while (queue.length > 0) {
    const item = queue.shift()
    try {
      result[item.s] = await countPages(item)
    } catch (error) {
      errors[item.s] = String(error.message || error).slice(0, 160)
    }
    done += 1
    if (done % 25 === 0) {
      fs.writeFileSync(outPath, JSON.stringify(result))
      console.log(`Готово ${done}, ошибок ${Object.keys(errors).length}`)
    }
  }
}

await Promise.all(Array.from({ length: Number(concurrencyArg) || 16 }, worker))
fs.writeFileSync(outPath, JSON.stringify(result))
console.log(`Посчитано файлов: ${Object.keys(result).length}. Ошибок: ${Object.keys(errors).length}`)
for (const [slug, message] of Object.entries(errors)) console.log(`  ${slug}: ${message}`)
