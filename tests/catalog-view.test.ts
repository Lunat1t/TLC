import assert from "node:assert/strict"
import test from "node:test"
import { catalogView } from "../src/lib/instructions/catalog-view.ts"

test("catalogView: вошедший без подписки видит каталог в режиме просмотра (тариф Free)", () => {
  assert.equal(catalogView(null, false), "login")
  assert.equal(catalogView(undefined, true), "login")
  assert.equal(catalogView("user-1", false), "preview")
  assert.equal(catalogView("user-1", true), "full")
})
