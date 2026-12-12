import assert from 'node:assert/strict'
import test from 'node:test'
import { knowledgeVerdict, parseKnowledgeAnswer, parseKnowledgeQuiz } from '../src/lib/knowledge.ts'
import { computeRibbon } from '../src/lib/rank-scale.ts'
import type { RoadmapCard } from '../src/lib/roadmap.ts'

test('вопросы теста разбираются, лишнее отбрасывается', () => {
  const quiz = parseKnowledgeQuiz({
    questionsLeft: 3,
    todayPoints: 1,
    questions: [
      { id: 'a', concept: 'Передача', rank: 1, prompt: 'Вопрос?', options: ['да', 'нет'], points: 3, review: true },
      { id: 'b', prompt: 'Без вариантов', options: ['один'] },
      { prompt: 'Без id', options: ['да', 'нет'] },
      'мусор',
    ],
  })
  assert.equal(quiz.questions.length, 1)
  assert.deepEqual(quiz.questions[0], { id: 'a', concept: 'Передача', rank: 1, prompt: 'Вопрос?', options: ['да', 'нет'], points: 3, review: true })
  assert.equal(quiz.questionsLeft, 3)
  assert.equal(quiz.todayPoints, 1)
  assert.deepEqual(parseKnowledgeQuiz(null), { questions: [], questionsLeft: 0, todayPoints: 0 })
})

test('правильный ответ клиенту в вопросах не приходит', () => {
  const quiz = parseKnowledgeQuiz({ questions: [{ id: 'a', prompt: 'В?', options: ['да', 'нет'], correct: 'да', correctAnswer: 'да' }] })
  assert.ok(!('correct' in quiz.questions[0]))
  assert.ok(!('correctAnswer' in quiz.questions[0]))
})

test('ответ базы разбирается с запасными значениями', () => {
  assert.deepEqual(parseKnowledgeAnswer({ correct: true, correctAnswer: 'да', explanation: ' ', points: 1, todayPoints: 2, totalPoints: 9 }), {
    correct: true, correctAnswer: 'да', explanation: null, points: 1, todayPoints: 2, totalPoints: 9,
  })
  assert.deepEqual(parseKnowledgeAnswer({}), { correct: false, correctAnswer: '', explanation: null, points: 0, todayPoints: 0, totalPoints: 0 })
})

test('слова под итогом зависят от доли верных', () => {
  assert.equal(knowledgeVerdict(4, 4).title, 'Отлично!')
  assert.equal(knowledgeVerdict(2, 4).title, 'Хорошо!')
  assert.equal(knowledgeVerdict(1, 4).title, 'Есть что повторить')
  assert.equal(knowledgeVerdict(0, 0).title, 'Разминка пройдена')
})

test('очки «Знания» идут в общую копилку ранга', () => {
  const card: RoadmapCard = {
    id: 'a', kit: 'ev3', rankIndex: 0, position: 0, instructionId: null, instructionSlug: null, title: 'a', summary: '',
    coverAssetId: null, hasPdf: false, mechanicsPoints: 2, logicPoints: 0, creativityPoints: 0,
  }
  const ribbon = computeRibbon([card], { a: { mechanicsDone: true } }, {}, 40)
  assert.equal(ribbon.totalPoints, 42)
  assert.equal(ribbon.rank, 1)
  assert.deepEqual(ribbon.builds.map((b) => b.at), [2])
  assert.equal(computeRibbon([card], {}, {}, Number.NaN).totalPoints, 0)
})

test('вопрос делится на условие и сам вопрос', async () => {
  const { splitPrompt } = await import('../src/lib/knowledge.ts')
  assert.deepEqual(splitPrompt('Робот едет прямо, но уходит влево. Какое колесо медленнее?'), {
    context: 'Робот едет прямо, но уходит влево.', ask: 'Какое колесо медленнее?',
  })
  assert.deepEqual(splitPrompt('«Если расстояние меньше 10, остановиться». Что это?'), {
    context: '«Если расстояние меньше 10, остановиться».', ask: 'Что это?',
  })
  assert.deepEqual(splitPrompt('Что делает кулачок?'), { context: '', ask: 'Что делает кулачок?' })
  assert.deepEqual(splitPrompt('Две сцепленные шестерёнки вращаются…'), { context: '', ask: 'Две сцепленные шестерёнки вращаются…' })
})
