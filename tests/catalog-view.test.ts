import assert from "node:assert/strict"
import test from "node:test"
import { catalogView } from "../src/lib/instructions/catalog-view.ts"

test("catalogView: гость и вошедший без подписки видят каталог в режиме просмотра", () => {
  assert.equal(catalogView(null, false), "preview")
  assert.equal(catalogView(undefined, true), "preview")
  assert.equal(catalogView("user-1", false), "preview")
  assert.equal(catalogView("user-1", true), "full")
})
