import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { rankNames } from "../src/lib/student-level.ts"
import test from "node:test"
import {
  RANK_UNLOCK_PERCENT,
  ROADMAP_TIER_NUMERALS,
  cardTotalPoints,
  computeKitRoadmapState,
  computeSkillLevel,
  getRoadmapCardCoverUrl,
  isMissingRoadmapMigrationError,
  isRoadmapCardCompleted,
  tierStepCost,
  type RoadmapCard,
  rankDivision,
} from "../src/lib/roadmap.ts"
import { tokenSkills } from "../src/lib/map-kits.ts"
import { rankGoal, roadSteps } from "../src/lib/rank-path.ts"

function makeCard(
  id: string,
  kit: RoadmapCard["kit"],
  rankIndex: number,
  position: number,
  m: number,
  l: number,
  t: number
): RoadmapCard {
  return {
    id,
    kit,
    rankIndex,
    position,
    instructionId: `inst-${id}`,
    instructionSlug: `slug-${id}`,
    title: `Robot ${id}`,
    summary: "",
    coverAssetId: null,
    hasPdf: true,
    mechanicsPoints: m,
    logicPoints: l,
    creativityPoints: t,
  }
}

// Доли по рангам (30, 45, 60 … 85 %) заменили единые 70 %: первые ранги проходятся быстро, старшие дольше.
test("tier step cost is the per-rank percent of tier points rounded up", () => {
  assert.deepEqual([...RANK_UNLOCK_PERCENT], [30, 45, 60, 70, 75, 80, 85, 85])
  assert.equal(tierStepCost(0), 0)
  assert.equal(tierStepCost(0, 3), 0)
  assert.equal(tierStepCost(1), 1)
  assert.equal(tierStepCost(5), 2)          // ранг 0: 30 % -> ceil(1.5)
  assert.equal(tierStepCost(10), 3)
  assert.equal(tierStepCost(11), 4)
  assert.equal(tierStepCost(10, 1), 5)      // ранг 1: 45 % -> ceil(4.5)
  assert.equal(tierStepCost(20, 3), 14)     // ранг 3: 70 %
  assert.equal(tierStepCost(7, 7), 6)       // ранг 7: 85 % -> ceil(5.95)
  assert.equal(tierStepCost(100, 99), 85)   // номер вне диапазона берёт последнюю долю
  assert.equal(cardTotalPoints({ mechanicsPoints: 4, logicPoints: 2, creativityPoints: 1 }), 7)
})

test("rank shares in TypeScript match the SQL function compute_kit_rank", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261128180000_roadmap_rank_shares.sql", import.meta.url), "utf8")
  const match = sql.match(/v_percents integer\[\] := array\[([\d,\s]+)\]/)
  assert.ok(match, "в миграции не найден массив v_percents")
  assert.deepEqual(match[1].split(",").map((value) => Number(value.trim())), [...RANK_UNLOCK_PERCENT])
})

test("skill levels advance every 5 points independently of rank", () => {
  const mech = tokenSkills[0]
  assert.equal(computeSkillLevel(mech, 0).level, 1)
  assert.equal(computeSkillLevel(mech, 4).level, 1)
  assert.equal(computeSkillLevel(mech, 4).currentInLevel, 4)
  assert.equal(computeSkillLevel(mech, 5).level, 2)
  assert.equal(computeSkillLevel(mech, 5).currentInLevel, 0)
  assert.equal(computeSkillLevel(mech, 12).level, 3)
  assert.equal(computeSkillLevel(mech, 12).currentInLevel, 2)
})

test("rank progression is per-kit, uses any skill points, and unlocks next tier at cumulative per-rank thresholds", () => {
  const cards = [
    // Rank 0 (Железо): total 7 -> stepCost = ceil(7 * 30%) = 3 -> unlocks Rank 1 at 3 pts
    makeCard("c0", "ev3", 0, 0, 4, 2, 1),
    // Rank 1 (Бронза): total 10 -> stepCost = ceil(10 * 45%) = 5 -> unlocks Rank 2 at 3 + 5 = 8 pts
    makeCard("c1", "ev3", 1, 0, 5, 3, 2),
    // Rank 2 (Серебро): total 5
    makeCard("c2", "ev3", 2, 0, 2, 2, 1),
    // Different kit (spike) should stay isolated
    makeCard("s0", "spike", 0, 0, 3, 2, 0),
    makeCard("s1", "spike", 1, 0, 3, 2, 0),
  ]

  // Only 1 creativity point on EV3 -> still Железо (needs 3)
  let state = computeKitRoadmapState("ev3", cards, {
    c0: { creativityDone: true },
  })
  assert.equal(state.totalPoints, 1)
  assert.equal(state.unlockedRank, 0)
  assert.equal(state.nextThreshold, 3)
  assert.equal(state.pointsToNext, 2)

  // Add 2 logic points -> total 3 -> unlocks Бронза (Rank 1) regardless of which skills
  state = computeKitRoadmapState("ev3", cards, {
    c0: { logicDone: true, creativityDone: true },
  })
  assert.equal(state.totalPoints, 3)
  assert.equal(state.unlockedRank, 1)
  assert.equal(state.nextThreshold, 8)
  assert.equal(state.pointsToNext, 5)

  // Spike kit remains at Железо (0 pts) independently of EV3
  const spikeState = computeKitRoadmapState("spike", cards, {
    c0: { mechanicsDone: true, creativityDone: true },
    c1: { mechanicsDone: true, logicDone: true, creativityDone: true },
  })
  assert.equal(spikeState.totalPoints, 0)
  assert.equal(spikeState.unlockedRank, 0)
  assert.equal(spikeState.nextThreshold, 2)
})

test("empty rank blocks jumping straight to higher ranks", () => {
  const cards = [
    makeCard("c0", "ev3", 0, 0, 6, 0, 0), // step = 5
    // Rank 1 intentionally empty!
    makeCard("c2", "ev3", 2, 0, 6, 0, 0),
  ]

  const state = computeKitRoadmapState("ev3", cards, {
    c0: { mechanicsDone: true },
  })
  assert.equal(state.totalPoints, 6)
  assert.equal(state.unlockedRank, 0)
  assert.equal(state.tiers[1].tierConfigured, false)
  assert.equal(state.tiers[2].tierConfigured, false)
  assert.equal(state.nextThreshold, null)
})

test("ratchet rule prevents rank rollback when new cards are added to already passed tiers", () => {
  const cardsAfterAddition = [
    makeCard("c0a", "ev3", 0, 0, 4, 1, 0), // 5
    makeCard("c0b", "ev3", 0, 1, 10, 0, 0), // +10 added later -> tier 0 total 15 -> step ceil(4.5) = 5
    makeCard("c1", "ev3", 1, 0, 5, 0, 0),  // tier 1 step ceil(2.25) = 3 -> threshold(2) = 8
    makeCard("c2", "ev3", 2, 0, 5, 0, 0),
  ]

  // Student previously unlocked Rank 1 with 4 pts; now threshold(1) jumped to 5
  const state = computeKitRoadmapState(
    "ev3",
    cardsAfterAddition,
    { c0a: { mechanicsDone: true } },
    1
  )
  assert.equal(state.computedRank, 0)
  assert.equal(state.unlockedRank, 1)
  assert.equal(state.tiers[1].unlocked, true)
  assert.equal(state.tiers[2].unlocked, false)
  assert.equal(state.nextThreshold, 8)
  assert.equal(state.pointsToNext, 4)
})

test("1-2 card tiers unlock cleanly without fractional deadlocks and completion helper checks positive rewards", () => {
  const oneCard = makeCard("single", "vex", 0, 0, 1, 0, 0)
  const twoCardsA = makeCard("a", "vex", 1, 0, 1, 1, 0) // 2
  const twoCardsB = makeCard("b", "vex", 1, 1, 1, 0, 0) // 1 -> tier 1 total = 3, step = ceil(1.35) = 2
  const r2 = makeCard("r2", "vex", 2, 0, 2, 0, 0)

  const cards = [oneCard, twoCardsA, twoCardsB, r2]
  const s1 = computeKitRoadmapState("vex", cards, { single: { mechanicsDone: true } })
  assert.equal(s1.unlockedRank, 1)
  assert.equal(isRoadmapCardCompleted(oneCard, { mechanicsDone: true }), true)
  assert.equal(isRoadmapCardCompleted(twoCardsA, { mechanicsDone: true }), false)
  assert.equal(isRoadmapCardCompleted(twoCardsA, { mechanicsDone: true, logicDone: true }), true)
})

test("isMissingRoadmapMigrationError only matches explicit missing schema/function codes", () => {
  assert.equal(isMissingRoadmapMigrationError({ code: "42883", message: "function does not exist" }), true)
  assert.equal(isMissingRoadmapMigrationError({ code: "42P01", message: "relation does not exist" }), true)
  assert.equal(isMissingRoadmapMigrationError({ code: "PGRST202", message: "missing rpc" }), true)
  assert.equal(isMissingRoadmapMigrationError({ code: "PGRST205", message: "missing table" }), true)

  assert.equal(isMissingRoadmapMigrationError({ code: "42501", message: "tlc_instruction_access permission denied" }), false)
  assert.equal(isMissingRoadmapMigrationError({ code: "57014", message: "canceling statement due to statement timeout in roadmap_cards" }), false)
  assert.equal(isMissingRoadmapMigrationError(new Error("tlc_roadmap_state failed")), false)
})

test("eight ranks go from iron to prime and each has a numeral", () => {
  assert.deepEqual([...rankNames], ["Железо", "Бронза", "Серебро", "Золото", "Алмаз", "Изумруд", "Рубин", "Прайм"])
  assert.equal(ROADMAP_TIER_NUMERALS.length, rankNames.length)
})

test("the eighth rank unlocks after all earlier tiers", () => {
  const cards = rankNames.map((_, rank) => makeCard(`r${rank}`, "ev3", rank, 0, 10, 0, 0))
  const progress = Object.fromEntries(cards.slice(0, 7).map((card) => [card.id, { mechanicsDone: true }]))
  const state = computeKitRoadmapState("ev3", cards, progress)
  assert.equal(state.tiers.length, 8)
  assert.equal(state.unlockedRank, 7)
  assert.equal(state.nextRankIndex, null)
})

test("дорога по ступеням: пройденные, текущая с долей отрезка и закрытые", () => {
  const tiers = ["Железо", "Бронза", "Серебро"].map((rankName, rankIndex) => ({
    rankIndex, rankName, numeral: "", cards: [], tierTotal: 0,
    threshold: [0, 12, 39][rankIndex], stepCost: [12, 27, 0][rankIndex],
    tierConfigured: rankIndex < 2, unlocked: false, current: false, pointsNeeded: null,
  }))
  const steps = roadSteps({ tiers, unlockedRank: 0, division: 2, totalPoints: 6 })
  assert.deepEqual(steps.slice(0, 4).map((s) => s.label), ["Железо 1", "Железо 2", "Железо 3", "Бронза 1"])
  assert.deepEqual(steps.slice(0, 4).map((s) => s.status), ["passed", "current", "locked", "locked"])
  assert.deepEqual(steps.slice(0, 4).map((s) => s.points), [0, 4, 8, 12])
  assert.deepEqual(steps.slice(0, 3).map((s) => s.filled), [1, 0.5, 0])
  assert.deepEqual(steps.slice(6).map((s) => s.points), [null, null, null])
  // Сохранённый ранг выше очков и пустая карта не ломают дорогу.
  assert.equal(roadSteps({ tiers, unlockedRank: 1, division: 1, totalPoints: 0 })[3].filled, 0)
  assert.equal(roadSteps({ tiers, unlockedRank: 2, division: 1, totalPoints: 99 })[6].filled, 0)
})

test("подпись под рангом: цель на своём, пройденный и закрытый", () => {
  const cards = [10, 40, 10].map((points, rank) => makeCard(`g${rank}`, "ev3", rank, 0, points, 0, 0))
  const state = computeKitRoadmapState("ev3", cards, { g0: { mechanicsDone: true } })
  assert.equal(state.unlockedRank, 1)
  assert.equal(rankGoal(state, 0), "Этот ранг уже твой. Роботов в ранге: 1.")
  assert.equal(rankGoal(state, 1), `До ступени «Бронза 3» осталось очков: 5`)
  assert.equal(rankGoal(state, 2), `Набери ${state.tiers[2].threshold} очков, осталось ${state.tiers[2].threshold - 10}. Роботов в ранге: 1.`)
  assert.equal(rankGoal(state, 3), "Роботы для этого ранга пока не добавлены.")
})

test("only the owner can edit the roadmap map: write RPCs use require_roadmap_map_editor", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261128200000_roadmap_map_editor_owner_only.sql", import.meta.url), "utf8")
  assert.match(sql, /create or replace function tlc_learning\.require_roadmap_map_editor\(\)[\s\S]*?public\.is_instruction_admin\(\)/)
  for (const name of ["tlc_roadmap_upsert_card", "tlc_roadmap_reorder_rank", "tlc_roadmap_delete_card", "tlc_roadmap_bulk_set"]) {
    const start = sql.indexOf(`create or replace function public.${name}(`)
    assert.ok(start >= 0, `${name} не найдена`)
    const body = sql.slice(start, sql.indexOf("\n$$;", start))
    assert.ok(body.includes("perform tlc_learning.require_roadmap_map_editor();"), `${name} должна проверять владельца`)
    assert.ok(!body.includes("require_roadmap_editor()"), `${name} не должна пускать преподавателей школ`)
  }
  // чтение каталога и зачёты ученикам остаются у преподавателей школ и этой миграцией не меняются
  for (const name of ["search_students", "student_progress", "set_student_skill", "admin_catalog"]) {
    assert.ok(!sql.includes(name), `${name} не должна меняться`)
  }
})

test("roadmap card cover comes from the same helper as the instruction catalog", async () => {
  const { catalogCoverUrl } = await import("../src/lib/instructions/card-cover.ts")
  const card = {
    ...makeCard("c1", "spike", 0, 0),
    instructionId: "11111111-1111-1111-1111-111111111111",
    instructionSlug: "spike-prime-0339",
    title: "Робот (0001)",
    coverAssetId: null,
    hasPdf: true,
  }
  // Готовая обложка каталога (а не первая страница PDF), как на странице инструкций.
  assert.equal(getRoadmapCardCoverUrl(card), "/instruction-covers/spike/0001.jpg")
  assert.equal(
    getRoadmapCardCoverUrl(card),
    catalogCoverUrl({ id: card.instructionId, slug: card.instructionSlug, title: card.title, kit: "spike", coverAssetId: null, hasPdf: true })
  )
  // Загруженная вручную обложка важнее готовой.
  assert.equal(
    getRoadmapCardCoverUrl({ ...card, coverAssetId: "asset-1" }),
    "/api/instruction-media/11111111-1111-1111-1111-111111111111/asset-1"
  )
  // Карточка без инструкции обложки не имеет.
  assert.equal(getRoadmapCardCoverUrl({ ...card, instructionId: null, instructionSlug: null }), null)
})

test("ступени 1–3 делят очки перехода ранга на трети и не меняют сам ранг", () => {
  const tiers = [
    { rankName: "Железо", threshold: 0, stepCost: 12, tierConfigured: true },
    { rankName: "Бронза", threshold: 12, stepCost: 27, tierConfigured: true },
  ]
  const label = (rank: number, points: number) => rankDivision(tiers, rank, points).rankLabel
  assert.deepEqual([0, 3, 4, 7, 8, 11].map((p) => label(0, p)), ["Железо 1", "Железо 1", "Железо 2", "Железо 2", "Железо 3", "Железо 3"])
  assert.deepEqual([12, 21, 30, 999].map((p) => label(1, p)), ["Бронза 1", "Бронза 2", "Бронза 3", "Бронза 3"])
  assert.deepEqual(rankDivision(tiers, 0, 0).nextStep, { label: "Железо 2", points: 4 })
  assert.deepEqual(rankDivision(tiers, 0, 9).nextStep, { label: "Бронза 1", points: 12 })
  assert.equal(rankDivision(tiers, 1, 40).nextStep, null)
  // Сохранённый ранг выше набранных очков: начинаем с первой ступени.
  assert.equal(label(1, 0), "Бронза 1")
})

test("ступени на пустом ранге не растут", () => {
  const tiers = [{ rankName: "Железо", threshold: 0, stepCost: 0, tierConfigured: false }]
  assert.deepEqual(rankDivision(tiers, 0, 50), { division: 1, rankLabel: "Железо 1", nextStep: null })
  assert.equal(computeKitRoadmapState("spike", []).rankLabel, "Железо 1")
})

