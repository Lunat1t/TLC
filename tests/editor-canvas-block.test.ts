import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const page = read('src/app/editor/page.tsx')
const block = read('src/components/editor/canvas-block.tsx')

const contextFields = () => {
  const type = block.slice(block.indexOf('export type EditorCanvasValue = {'), block.indexOf('\n}\n', block.indexOf('export type EditorCanvasValue = {')))
  return [...type.matchAll(/^  (\w+): /gm)].map((m) => m[1])
}

test('the page renders board blocks through CanvasBlock inside the provider', () => {
  assert.ok(page.includes('<EditorCanvasProvider value={canvasValue}>'))
  assert.ok(page.includes('{blocks.map((block) => <CanvasBlock key={block.id} block={block} />)}'))
})

test('every context field is provided by the page and read by the block', () => {
  const fields = contextFields()
  assert.ok(fields.length > 20, 'context lists the editor state the block uses')
  const value = page.slice(page.indexOf('const canvasValue: EditorCanvasValue = {'), page.indexOf('\n  }', page.indexOf('const canvasValue: EditorCanvasValue = {')))
  const destructured = block.slice(block.indexOf('const {', block.indexOf('export function CanvasBlock')), block.indexOf('} = useEditorCanvas()'))
  for (const field of fields) {
    assert.match(value, new RegExp(`\\b${field},`), `page provides ${field}`)
    assert.match(destructured, new RegExp(`\\b${field},`), `block reads ${field}`)
  }
})
