import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(new URL('../supabase/migrations/20261129140000_publish_requires_pro.sql', import.meta.url), 'utf8')
const access = readFileSync(new URL('../src/lib/instructions/access.ts', import.meta.url), 'utf8')

test('publishing to the catalog needs an admin or a teacher of a school with an active Pro subscription', () => {
  assert.match(migration, /create or replace function public\.can_publish_to_catalog\(\)/)
  assert.match(migration, /public\.is_instruction_admin\(\)/)
  assert.match(migration, /s\.plan = 'school_pro' and s\.status = 'active'/)
  assert.match(migration, /s\.current_period_end is null or s\.current_period_end > now\(\)/)
  assert.match(migration, /p\.role = 'teacher' and p\.onboarding_complete/)
  assert.doesNotMatch(migration, /school_mini/)
})

test('the migration keeps can_publish_instruction for reading and roadmap checks', () => {
  assert.doesNotMatch(migration, /create or replace function public\.can_publish_instruction/)
  assert.doesNotMatch(migration, /drop function/i)
  // Остальные функции, которые зовут старую проверку (зачёты, доступ к инструкциям), миграция не переписывает.
  assert.match(migration, /p\.proname in \('publish_drive_instruction', 'update_instruction_card_admin'\)/)
})

test('cover policies and server publisher check use the new rule', () => {
  for (const name of ['Teacher uploads own covers', 'Teacher reads own covers', 'Teacher removes unused own covers']) {
    assert.ok(migration.includes(`alter policy "${name}" on storage.objects`), name)
  }
  assert.equal((migration.match(/public\.can_publish_to_catalog\(\)/g) || []).length >= 5, true)
  assert.ok(access.includes('client.rpc("can_publish_to_catalog")'))
  assert.equal(access.includes('rpc("can_publish_instruction")'), false)
})
