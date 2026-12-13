import assert from 'node:assert/strict'
import test from 'node:test'
import { KNOWLEDGE_BANK } from '../src/lib/knowledge-bank.ts'
import { KNOWLEDGE_VISUAL_KINDS, parseKnowledgeVisual, renderKnowledgeVisual } from '../src/lib/knowledge-visual.ts'
import { parseKnowledgeQuiz } from '../src/lib/knowledge.ts'

test('в банке по 10 вопросов на каждый из восьми рангов', () => {
  for (let rank = 0; rank < 8; rank += 1) {
    assert.equal(KNOWLEDGE_BANK.filter((q) => q.rank === rank).length, 10, `ранг ${rank}`)
  }
  assert.equal(KNOWLEDGE_BANK.length, 80)
})

test('у каждого вопроса есть верный ответ первым, без повторов, и очки растут с рангом', () => {
  const prompts = new Set<string>()
  for (const q of KNOWLEDGE_BANK) {
    assert.ok(q.options.length >= 3 && q.options.length <= 4, q.prompt)
    assert.equal(new Set(q.options).size, q.options.length, q.prompt)
    assert.ok(q.prompt.trim().length > 8 && q.options.every((o) => o.trim() !== ''), q.prompt)
    assert.ok(q.points >= 1 + Math.floor(q.rank / 2) && q.points <= 3 + Math.floor(q.rank / 2), `${q.prompt}: ${q.points}`)
    assert.ok(!prompts.has(q.prompt), `повтор: ${q.prompt}`)
    prompts.add(q.prompt)
  }
  const avg = (rank: number) => {
    const list = KNOWLEDGE_BANK.filter((q) => q.rank === rank)
    return list.reduce((sum, q) => sum + q.points, 0) / list.length
  }
  assert.ok(avg(7) > avg(3) && avg(3) > avg(0))
})

test('рисунки к вопросам банка разбираются и рисуются, в каждом ранге есть хотя бы один', () => {
  const kinds = new Set<string>()
  for (const q of KNOWLEDGE_BANK) {
    if (!q.visual) continue
    const visual = parseKnowledgeVisual(q.visual)
    assert.ok(visual, q.prompt)
    kinds.add(visual.kind)
    const svg = renderKnowledgeVisual(visual)
    assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>') && svg.length > 400, q.prompt)
  }
  for (let rank = 0; rank < 8; rank += 1) {
    assert.ok(KNOWLEDGE_BANK.some((q) => q.rank === rank && q.visual), `нет рисунка у ранга ${rank}`)
  }
  assert.equal(kinds.size, KNOWLEDGE_VISUAL_KINDS.length, `не использованы виды: ${KNOWLEDGE_VISUAL_KINDS.filter((k) => !kinds.has(k)).join(', ')}`)
})

test('мусорное описание рисунка отбрасывается, числа зажимаются в разумные пределы', () => {
  assert.equal(parseKnowledgeVisual(null), null)
  assert.equal(parseKnowledgeVisual({ kind: 'unknown' }), null)
  assert.equal(parseKnowledgeVisual({ kind: 'blocks', lines: [] }), null)
  assert.deepEqual(parseKnowledgeVisual({ kind: 'gears', a: 1, b: 999 }), { kind: 'gears', a: 8, b: 40 })
  assert.deepEqual(parseKnowledgeVisual({ kind: 'wheel', size: 9 }), { kind: 'wheel', size: 2 })
  const blocks = parseKnowledgeVisual({ kind: 'blocks', lines: ['<script>alert(1)</script>', 5, 'ok'] })
  assert.ok(blocks && blocks.kind === 'blocks')
  assert.ok(!renderKnowledgeVisual(blocks).includes('<script>'))
})

test('вопрос из базы приходит с рисунком, без рисунка поле отсутствует', () => {
  const quiz = parseKnowledgeQuiz({
    questions: [
      { id: 'a', prompt: 'Вопрос с рисунком?', options: ['да', 'нет'], visual: { kind: 'cam' } },
      { id: 'b', prompt: 'Вопрос без рисунка?', options: ['да', 'нет'], visual: { kind: 'мусор' } },
    ],
  })
  assert.deepEqual(quiz.questions[0].visual, { kind: 'cam' })
  assert.ok(!('visual' in quiz.questions[1]))
})

test('вопросы написаны для малышей: короткие и без длинных вариантов ответа', () => {
  for (const q of KNOWLEDGE_BANK) {
    assert.ok(q.prompt.length <= 100, `длинный вопрос (${q.prompt.length}): ${q.prompt}`)
    for (const option of q.options) assert.ok(option.length <= 50, `длинный ответ (${option.length}): ${option}`)
  }
  const average = KNOWLEDGE_BANK.reduce((sum, q) => sum + q.prompt.length, 0) / KNOWLEDGE_BANK.length
  assert.ok(average <= 70, `в среднем вопрос ${Math.round(average)} знаков`)
})
