import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), 'utf8')
const migration = read('supabase/migrations/20261203180000_profile_role_lock.sql')

test('clients can no longer write role or other registration fields directly', () => {
  assert.match(migration, /revoke insert, update on public\.profiles from anon, authenticated;/)
  assert.match(migration, /grant update \(nickname, avatar, updated_at\) on public\.profiles to authenticated;/)
  assert.doesNotMatch(migration, /grant (insert|update)[^;]*\b(role|login|onboarding_complete|student_link_token)\b/)
})

test('onboarding runs once: a finished profile cannot pick a new role', () => {
  assert.match(migration, /create or replace function public\.complete_tlc_onboarding/)
  assert.match(migration, /where id = auth\.uid\(\) and onboarding_complete\) then\s+raise exception 'onboarding_already_complete'/)
})

test('the site writes only nickname and avatar to profiles', () => {
  const files: string[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSync(new URL(dir, root), { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`
      if (entry.isDirectory()) walk(path)
      else if (/\.(ts|tsx)$/.test(entry.name)) files.push(path)
    }
  }
  walk('src')
  for (const path of files) {
    const source = read(path)
    for (const match of source.matchAll(/from\("profiles"\)\s*\.(update|insert|upsert)\(\{([^}]*)\}/g)) {
      const fields = match[2].split(',').map((part) => part.split(':')[0].trim()).filter(Boolean)
      for (const field of fields) assert.ok(['nickname', 'avatar'].includes(field), `${path}: ${match[1]} ${field}`)
      assert.equal(match[1], 'update', `${path}: ${match[1]}`)
    }
  }
})
