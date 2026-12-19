import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SEASONS,
  almatyToday,
  computeAgenda,
  computeSeasonRoad,
  daysWord,
  formatDay,
  formatStageDates,
  inDays,
  pickSeason,
  STATION_GAP_DAYS,
  type CompetitionSeason,
} from '../src/lib/season-road.ts'

const season2027 = SEASONS.find((season) => season.id === 'season-2027') as CompetitionSeason

test('даты Роботека совпадают с письмом «Дарына»', () => {
  const robotek = season2027.stations.find((station) => station.id === 'robotek-2027')
  assert.ok(robotek)
  const final = robotek.stages.find((stage) => stage.label === 'Финал')
  assert.deepEqual([final?.startsOn, final?.endsOn], ['2027-03-03', '2027-03-04'])
  const birlik = robotek.stages.find((stage) => stage.label.includes('Бірлік'))
  assert.deepEqual([birlik?.startsOn, birlik?.endsOn, birlik?.applyBy], ['2027-01-30', '2027-01-31', '2027-01-20'])
  const astana = robotek.stages.find((stage) => stage.label.startsWith('Отбор Астаны'))
  assert.deepEqual([astana?.startsOn, astana?.endsOn, astana?.applyBy], ['2027-01-16', '2027-01-17', '2027-01-11'])
  const regions = robotek.stages.find((stage) => stage.label.includes('в регионах'))
  assert.deepEqual([regions?.startsOn, regions?.endsOn], [null, '2027-02-15'])
  // У каждого отбора подписано, для кого он и сколько мест проходит в финал.
  for (const stage of robotek.stages) assert.ok(stage.note, stage.label)
})

test('у каждой лиги своя заявка на дороге', () => {
  const road = computeSeasonRoad(season2027, '2026-12-13')
  const applies = road.events.filter((event) => event.kind === 'apply' && event.stationId === 'robotek-2027')
  assert.deepEqual(applies.map((event) => event.date), ['2027-01-11', '2027-01-20'])
  assert.ok(applies.every((event) => event.label.startsWith('Заявка: ')))
})

test('подписи дат и дней', () => {
  assert.equal(formatDay('2027-03-03'), '3 марта')
  assert.equal(formatStageDates({ startsOn: '2027-01-30', endsOn: '2027-01-31' }), '30–31 января')
  assert.equal(formatStageDates({ startsOn: null, endsOn: '2027-02-15' }), 'до 15 февраля')
  assert.equal(formatStageDates({ startsOn: '2027-06-01', endsOn: '2027-06-30', approximate: 'month' }), 'июнь, точная дата ожидается')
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
  assert.equal(road.next?.event.stationId, 'atlantia-2027')
  assert.equal(road.next?.event.date, '2027-01-05')
  assert.equal(road.next?.days, 23)
  assert.equal(road.nextStep?.event.date, '2026-12-20')
  // У каждой станции с датами главная точка одна — её последний этап.
  const main = road.events.filter((event) => event.kind === 'station')
  assert.equal(main.length, road.stationOrder.length - road.pending.length)
  assert.equal(main.find((event) => event.stationId === 'robotek-2027')?.label, 'Финал')
})

test('этап из двух дней не прошёл, пока идёт второй день', () => {
  const road = computeSeasonRoad(season2027, '2027-01-31')
  const birlik = road.events.find((event) => event.kind === 'stage' && event.label.includes('Бірлік'))
  assert.equal(birlik?.past, false)
  assert.equal(road.next?.event.label, birlik?.label)
  const later = computeSeasonRoad(season2027, '2027-02-01')
  assert.equal(later.events.find((event) => event.kind === 'stage' && event.label.includes('Бірлік'))?.past, true)
})

test('после сезона дорога закрыта', () => {
  const road = computeSeasonRoad(season2027, '2028-01-05')
  assert.equal(road.phase, 'after')
  assert.equal(road.next, null)
})

test('остальные соревнования 2027: даты из сверенной таблицы, прошедшие этапы 2026 не входят', () => {
  const dates = (id: string) => season2027.stations.find((station) => station.id === id)?.stages.map((stage) => [stage.startsOn, stage.endsOn])
  assert.deepEqual(dates('atlantia-2027'), [['2027-01-05', '2027-01-09'], ['2027-05-26', '2027-05-30']])
  assert.deepEqual(dates('smart-robot-games-2027'), [['2027-01-08', '2027-01-08']])
  assert.deepEqual(dates('robocoach-cup-2027'), [['2027-01-09', '2027-01-09'], ['2027-05-27', '2027-05-27']])
  assert.deepEqual(dates('alem-tech-fest-2027'), [['2027-02-18', '2027-02-21']])
  assert.deepEqual(dates('fibonacci-2027'), [['2027-02-27', '2027-02-28'], ['2027-04-21', '2027-04-25'], ['2027-11-01', '2027-11-05']])
  assert.deepEqual(dates('astana-tech-cup-2027'), [['2027-05-15', '2027-05-16'], ['2027-08-01', '2027-08-31']])
  assert.deepEqual(dates('almaty-tech-cup-2027'), [['2027-06-01', '2027-06-30']])
  const atc = season2027.stations.find((station) => station.id === 'astana-tech-cup-2027')
  assert.equal(atc?.stages[0].applyBy, '2027-04-30')
  for (const station of season2027.stations) {
    assert.ok(station.source, station.id)
    for (const stage of station.stages) assert.ok((stage.startsOn ?? stage.endsOn) >= '2027-01-01', `${station.id}: ${stage.label}`)
  }
})

test('зарубежные этапы помечены как международные', () => {
  const intl = season2027.stations.flatMap((station) => station.stages.filter((stage) => stage.international).map((stage) => stage.place))
  assert.deepEqual(intl.sort(), ['Анталья, Турция', 'Анталья, Турция', 'Барселона, Испания', 'Пекин, Китай', 'Рим, Италия'])
  for (const station of season2027.stations) {
    for (const stage of station.stages) if (!stage.international) assert.match(stage.place, /Астана|Алматы|регионах/, stage.label)
  }
})

test('этап с одним месяцем стоит в середине месяца и не попадает в отсчёт', () => {
  const road = computeSeasonRoad(season2027, '2027-05-31')
  const almaty = road.events.find((event) => event.stationId === 'almaty-tech-cup-2027')
  assert.equal(almaty?.date, '2027-06-15')
  assert.equal(almaty?.approximate, true)
  assert.equal(almaty?.dateText, 'июнь, точная дата ожидается')
  assert.equal(road.next?.event.stationId, 'fibonacci-2027')
  assert.equal(road.next?.event.date, '2027-11-01')
})

test('FLL и WRO ждут дат и не стоят на дороге', () => {
  const road = computeSeasonRoad(season2027, '2026-12-13')
  assert.deepEqual(road.pending.map((station) => station.id), ['fll-2027', 'wro-2027'])
  for (const station of road.pending) {
    assert.ok(station.pending, station.id)
    assert.ok(!road.events.some((event) => event.stationId === station.id), station.id)
  }
  assert.deepEqual(road.stationOrder.slice(-2), ['fll-2027', 'wro-2027'])
})

test('близкие станции раздвигаются, а месяцы и точки идут по порядку', () => {
  const road = computeSeasonRoad(season2027, '2026-12-13')
  const big = road.events.filter((event) => event.kind === 'station' || event.kind === 'stage')
  for (let i = 1; i < big.length; i += 1) {
    assert.ok((big[i].at - big[i - 1].at) * road.length >= STATION_GAP_DAYS - 1e-9, `${big[i - 1].label} → ${big[i].label}`)
  }
  for (let i = 1; i < road.events.length; i += 1) assert.ok(road.events[i].at >= road.events[i - 1].at, road.events[i].key)
  const shares = road.months.reduce((sum, month) => sum + month.share, 0)
  assert.ok(Math.abs(shares - 1) < 1e-9)
  // Январь с пятью стартами шире обычного месяца.
  const january = road.months.find((month) => month.key === '2027-01')
  const april = road.months.find((month) => month.key === '2027-04')
  assert.ok((january?.share ?? 0) > 2 * (april?.share ?? 0))
})

test('список событий берёт те же этапы, что и дорога, по порядку дат', () => {
  const road = computeSeasonRoad(season2027, '2026-12-19')
  const agenda = computeAgenda(road)
  const onRoad = road.events.filter((event) => event.kind === 'station' || event.kind === 'stage').map((event) => event.key)
  assert.deepEqual(agenda.map((item) => item.key), onRoad)
  // Заявка лиги стоит внутри своего этапа.
  const birlik = agenda.find((item) => item.label.includes('Бірлік'))
  assert.equal(birlik?.apply?.date, '2027-01-20')
  assert.equal(agenda.find((item) => item.label === 'Финал')?.apply, null)
  // Подсвечен ровно один ближайший этап, он совпадает с road.next.
  const upcoming = agenda.filter((item) => item.upcoming)
  assert.equal(upcoming.length, 1)
  assert.equal(upcoming[0].key, road.next?.event.key)
  assert.ok((upcoming[0].days ?? -1) >= 0)
  // Прошедшие приглушены и без отсчёта дней; примерные даты тоже.
  const later = computeAgenda(computeSeasonRoad(season2027, '2027-03-10'))
  assert.ok(later.some((item) => item.past))
  assert.ok(later.filter((item) => item.past).every((item) => item.days === null && !item.upcoming))
  assert.ok(later.filter((item) => item.approximate).every((item) => item.days === null))
})
