import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { VERTICAL_ROAD_MAX_WIDTH, VERTICAL_ROAD_QUERY, VERTICAL_ROAD_STYLES } from '../src/lib/road-layout.ts'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('дороги становятся вертикальными на той же ширине, на которой хук меняет прокрутку', () => {
  assert.equal(VERTICAL_ROAD_QUERY, `(max-width: ${VERTICAL_ROAD_MAX_WIDTH}px)`)
  for (const path of VERTICAL_ROAD_STYLES) {
    const css = read(path)
    assert.ok(css.includes(`@media ${VERTICAL_ROAD_QUERY}`), `${path}: нет блока ${VERTICAL_ROAD_QUERY}`)
  }
  assert.ok(read('src/components/ui/use-vertical-road.ts').includes('VERTICAL_ROAD_QUERY'))
})

test('точки на дороге ставятся через переменную, а не через left: так их можно поставить и по вертикали', () => {
  const views = [
    'src/components/ranks/rank-ribbon.tsx',
    'src/components/season/season-road-view.tsx',
    'src/components/students/class-ribbon.tsx',
  ]
  for (const path of views) {
    const source = read(path)
    assert.ok(!/style=\{\{\s*(left|width):/.test(source), `${path}: позиция на дороге задана через left/width`)
  }
})
