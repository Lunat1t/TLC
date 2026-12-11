import assert from 'node:assert/strict'
import test from 'node:test'
import { applyTopicChange, cleanTopic, countTopics, filterManagerCards, NO_TOPIC, parseTopicChange } from '../src/lib/instructions/topic-edit.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const card = (title: string, topics: string[], kit: 'spike' | 'ev3' = 'spike') => ({ title, slug: title.toLowerCase(), summary: '', kit, topics })

test('applyTopicChange убирает и добавляет теги без дублей и сохраняет порядок', () => {
  assert.deepEqual(applyTopicChange(['Машины', 'Роботы'], ['Игры', 'Роботы'], ['Машины']), ['Роботы', 'Игры'])
  assert.deepEqual(applyTopicChange([], ['  Игры  ', ''], []), ['Игры'])
  // Переименование: старый убран, новый дописан; если новый уже был, теги сливаются в один.
  assert.deepEqual(applyTopicChange(['Авто', 'Машины'], ['Машины'], ['Авто']), ['Машины'])
})

test('cleanTopic схлопывает пробелы и отклоняет слишком длинный тег', () => {
  assert.equal(cleanTopic('  Умный   дом '), 'Умный дом')
  assert.equal(cleanTopic('я'.repeat(41)), '')
})

test('parseTopicChange проверяет карточки и теги', () => {
  assert.deepEqual(parseTopicChange({ ids: [id(1), id(1)], add: [' Игры '], remove: [] }), { ids: [id(1)], add: ['Игры'], remove: [] })
  assert.throws(() => parseTopicChange({ ids: [], add: ['Игры'] }))
  assert.throws(() => parseTopicChange({ ids: ['x'], add: ['Игры'] }))
  assert.throws(() => parseTopicChange({ ids: [id(1)] }))
  assert.throws(() => parseTopicChange({ ids: [id(1)], add: ['я'.repeat(41)] }), /40/)
})

test('countTopics считает карточки на тег и ставит частые первыми', () => {
  const list = [card('a', ['Роботы', 'Игры']), card('b', ['Роботы', 'Роботы']), card('c', [])]
  assert.deepEqual(countTopics(list), [{ name: 'Роботы', count: 2 }, { name: 'Игры', count: 1 }])
})

test('filterManagerCards ищет по словам, набору, тегу и «без тегов»', () => {
  const list = [card('Робот-пёс 0263', ['Животные']), card('Машина 0100', ['Машины']), card('Вентилятор', [], 'ev3')]
  assert.equal(filterManagerCards(list, { query: 'пёс 0263', kit: '', topic: '' }).length, 1)
  assert.equal(filterManagerCards(list, { query: '', kit: 'ev3', topic: '' })[0].title, 'Вентилятор')
  assert.equal(filterManagerCards(list, { query: '', kit: '', topic: 'Машины' })[0].title, 'Машина 0100')
  assert.equal(filterManagerCards(list, { query: '', kit: '', topic: NO_TOPIC })[0].title, 'Вентилятор')
  assert.equal(filterManagerCards(list, { query: 'животные', kit: '', topic: '' }).length, 1)
})

test('topicHue даёт тегу один и тот же оттенок и разные оттенки разным тегам', async () => {
  const { topicHue } = await import('../src/lib/instructions/topic-edit.ts')
  const names = ['Спорт', 'SPIKE Prime', 'Роботы', 'Игры', 'Машины', 'Животные', 'Механизмы', 'Вентиляторы']
  for (const name of names) {
    assert.equal(topicHue(name), topicHue(name))
    assert.ok(Number.isInteger(topicHue(name)) && topicHue(name) >= 0 && topicHue(name) < 360)
  }
  assert.ok(new Set(names.map(topicHue)).size >= 7, 'оттенки почти не повторяются')
})
