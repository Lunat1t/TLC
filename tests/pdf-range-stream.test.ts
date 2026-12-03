import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createSkippingRangeReadableStream } from '../src/lib/instructions/pdf-range.ts'

const bytes = (text: string) => new TextEncoder().encode(text)
const source = (chunks: Uint8Array[]) => {
  let pulled = 0
  let canceled = false
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (pulled < chunks.length) controller.enqueue(chunks[pulled++])
      else controller.close()
    },
    cancel() { canceled = true },
  })
  return { reader: stream.getReader(), pulled: () => pulled, canceled: () => canceled }
}
const read = async (stream: ReadableStream<Uint8Array>) => {
  const out: number[] = []
  const reader = stream.getReader()
  while (true) {
    const { done, value } = await reader.read()
    if (done) return new TextDecoder().decode(new Uint8Array(out))
    out.push(...value)
  }
}

const file = '%PDF-0123456789abcdefghij'

test('streams only the requested bytes across chunk borders', async () => {
  const { reader } = source([bytes(file.slice(0, 7)), bytes(file.slice(7, 12)), bytes(file.slice(12))])
  assert.equal(await read(createSkippingRangeReadableStream(reader, 6, 14, 1000)), file.slice(6, 15))
})

test('stops reading the source once the range is sent', async () => {
  const chunks = [bytes(file.slice(0, 8)), bytes(file.slice(8, 16)), bytes(file.slice(16, 24)), bytes(file.slice(24))]
  const src = source(chunks)
  assert.equal(await read(createSkippingRangeReadableStream(src.reader, 0, 9, 1000)), file.slice(0, 10))
  assert.ok(src.pulled() < chunks.length, 'the rest of the file is not downloaded')
})

test('holds bytes until the %PDF- signature is confirmed, even in tiny chunks', async () => {
  const { reader } = source([bytes('%P'), bytes('DF'), bytes('-0123')])
  assert.equal(await read(createSkippingRangeReadableStream(reader, 0, 6, 1000)), '%PDF-01')
})

test('rejects a non-PDF answer without sending any byte', async () => {
  const { reader } = source([bytes('<html>login</html>')])
  const out = createSkippingRangeReadableStream(reader, 0, 3, 1000).getReader()
  await assert.rejects(out.read(), /invalid_pdf/)
})

test('enforces the size limit while skipping', async () => {
  const { reader } = source([bytes(file.slice(0, 10)), bytes(file.slice(10))])
  const out = createSkippingRangeReadableStream(reader, 20, 24, 12).getReader()
  await assert.rejects(out.read(), /large_pdf/)
})

test('a range past the end of the file just closes the stream', async () => {
  const { reader } = source([bytes(file)])
  assert.equal(await read(createSkippingRangeReadableStream(reader, 20, 500, 1000)), file.slice(20))
})

test('the document route no longer buffers the whole file for unknown sizes', () => {
  const route = readFileSync(new URL('../src/app/api/instructions/[slug]/document/route.ts', import.meta.url), 'utf8')
  // Buffer.concat остаётся только для первых пяти байтов в readPrefixAndVerifyPdf.
  assert.equal(route.includes('Buffer.concat(chunks, total)'), false)
  assert.equal(route.includes('chunks.push(value)\n      }\n      const full'), false)
  assert.ok(route.includes('createSkippingRangeReadableStream(reader, parsedRange.start, parsedRange.end, MAX_PDF_BYTES)'))
  assert.ok(route.includes('-${parsedRange.end}/*`'))
})
