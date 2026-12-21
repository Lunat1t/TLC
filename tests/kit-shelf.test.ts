import assert from "node:assert/strict"
import test from "node:test"
import { kitsByMaker, parseRecent, pushRecent, shelfKits } from "../src/lib/kit-shelf.ts"

test("в ряду только готовые наборы, если выбран готовый", () => {
  assert.deepEqual(shelfKits([], "spike"), ["spike", "ev3"])
})

test("выбранный неготовый набор тоже стоит в ряду", () => {
  assert.deepEqual(shelfKits([], "vex"), ["spike", "ev3", "vex"])
})

test("последний запущенный набор стоит первым", () => {
  assert.deepEqual(shelfKits(["ev3"], "spike"), ["ev3", "spike"])
  assert.deepEqual(shelfKits(["vex", "ev3"], "vex"), ["vex", "ev3", "spike"])
})

test("запуск поднимает набор в начало без повторов", () => {
  assert.deepEqual(pushRecent(["spike", "ev3"], "ev3"), ["ev3", "spike"])
  assert.deepEqual(pushRecent([], "spike"), ["spike"])
})

test("список недавних читается без ошибок из мусора", () => {
  assert.deepEqual(parseRecent(null), [])
  assert.deepEqual(parseRecent("{"), [])
  assert.deepEqual(parseRecent('{"a":1}'), [])
  assert.deepEqual(parseRecent('["ev3","lego","ev3","spike"]'), ["ev3", "spike"])
})

test("все наборы сгруппированы по производителю", () => {
  assert.deepEqual(
    kitsByMaker().map((group) => [group.maker, group.kits.map((kit) => kit.id)]),
    [["LEGO", ["spike", "ev3", "wedo"]], ["Arduino", ["arduino"]], ["VEX Robotics", ["vex"]]],
  )
})
