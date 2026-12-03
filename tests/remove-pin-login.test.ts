import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), 'utf8')
const migration = read('supabase/migrations/20261203140000_remove_pin_login.sql')
const auth = read('src/lib/auth.ts')

test('the database login check no longer accepts a four-digit PIN', () => {
  assert.match(migration, /create or replace function public\.resolve_tlc_pin_login\(p_login text,p_pin text\)/)
  assert.match(migration, /length\(p_pin\)<8 or octet_length\(p_pin\)>72 then return null;/)
  assert.doesNotMatch(migration, /\[0-9\]\{4\}/)
  assert.doesNotMatch(migration, /tlc-pin-v1-/)
  assert.match(migration, /extensions\.crypt\(p_pin,v_hash\)<>v_hash/)
})

test('the attempt limit and grants stay as they were', () => {
  assert.match(migration, /if v_attempts>5 then return null;/)
  assert.match(migration, /interval '15 minutes'/)
  assert.match(migration, /grant execute on function public\.resolve_tlc_pin_login\(text,text\) to anon,authenticated;/)
})

test('the client sends the password unchanged and has no PIN mapping', () => {
  assert.equal(auth.includes('tlc-pin-v1-'), false)
  assert.equal(auth.includes('pinPassword'), false)
  assert.ok(auth.includes('p_pin: password'))
})
