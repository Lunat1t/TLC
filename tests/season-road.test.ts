import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SEASONS,
  almatyToday,
  computeSeasonRoad,
  daysWord,
  formatDay,
  formatStageDates,
  inDays,
  pickSeason,
  type CompetitionSeason,
} from '../src/lib/season-road.ts'

const season2027 = SEASONS.find((season) => season.id === 'season-2027') as CompetitionSeason

test('даты Роботека совпадают с письмом «Дарына»', () => {
  const robotek = season2027.stations.find((station) => station.id === 'robotek-2027')
  assert.ok(robotek)
  assert.equal(robotek.applyBy, '2027-01-20')
  const final = robotek.stages.find((stage) => stage.label === 'Финал')
  assert.deepEqual([final?.startsOn, final?.endsOn], ['2027-03-03', '2027-03-04'])
  const birlik = robotek.stages.find((stage) => stage.label.includes('Бірлік'))
  assert.deepEqual([birlik?.startsOn, birlik?.endsOn], ['2027-01-30', '2027-01-31'])
})

test('подписи дат и дней', () => {
  assert.equal(formatDay('2027-03-03'), '3 марта')
  assert.equal(formatStageDates({ startsOn: '2027-01-30', endsOn: '2027-01-31' }), '30–31 января')
  assert.equal(formatStageDates({ startsOn: null, endsOn: '2027-02-15' }), 'до 15 февраля')
  assert.equal(daysWord(1), 'день')
  assert.equal(daysWord(3), 'дня')
  assert.equal(daysWord(11), 'дней')
  assert.equal(daysWord(22), 'дня')
  assert.equal(inDays(0), 'сегодня')
  assert.equal(inDays(1), 'завтра')
  assert.equal(inDays(5), 'через 5 дней')
})

test('сегодня считается по Алматы', () => {
  assert.equal(almatyToday(new Date('2026-12-12T20:00:00Z')), '2026-12-13')
  assert.equal(almatyToday(new Date('2026-12-12T18:00:00Z')), '2026-12-12')
})

test('выбирается идущий сезон', () => {
  assert.equal(pickSeason(SEASONS, '2026-12-13')?.id, 'season-2027')
  assert.equal(pickSeason([], '2026-12-13'), null)
})

test('дорога: ближайшая станция, следующий шаг и финал как главная станция', () => {
  const road = computeSeasonRoad(season2027, '2026-12-13')
  assert.equal(road.phase, 'during')
  assert.equal(road.months[0].key, '2026-12')
  assert.equal(road.months.length, 13)
  assert.equal(road.next?.event.date, '2027-01-30')
  assert.equal(road.next?.days, 48)
  assert.equal(road.nextStep?.event.date, '2026-12-20')
  const main = road.events.filter((event) => event.kind === 'station')
  assert.deepEqual(main.map((event) => event.label), ['Финал'])
})

test('этап из двух дней не прошёл, пока идёт второй день', () => {
  const road = computeSeasonRoad(season2027, '2027-01-31')
  const birlik = road.events.find((event) => event.label.includes('Бірлік'))
  assert.equal(birlik?.past, false)
  assert.equal(road.next?.event.label, birlik?.label)
  const later = computeSeasonRoad(season2027, '2027-02-01')
  assert.equal(later.events.find((event) => event.label.includes('Бірлік'))?.past, true)
})

test('после сезона дорога закрыта', () => {
  const road = computeSeasonRoad(season2027, '2028-01-05')
  assert.equal(road.phase, 'after')
  assert.equal(road.next, null)
})
