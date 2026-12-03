import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), 'utf8')
const migration = read('supabase/migrations/20261203120000_instruction_document_access.sql')

test('Drive file id is no longer readable by anon or authenticated directly', () => {
  assert.match(migration, /revoke all on function public\.published_instruction_drive_file\(text\) from public, anon, authenticated;/)
  assert.match(migration, /grant execute on function public\.published_instruction_drive_file\(text\) to service_role;/)
  // Ни одна строка миграции не возвращает прямой доступ anon/authenticated.
  assert.doesNotMatch(migration, /grant execute on function public\.published_instruction_drive_file\(text\) to [^;]*(anon|authenticated)/)
})

test('the gated function checks the same access rule as the site', () => {
  assert.match(migration, /create or replace function public\.instruction_document_file\(p_slug text\)/)
  assert.match(migration, /if auth\.uid\(\) is null then\s+return null;/)
  assert.match(migration, /public\.can_publish_instruction\(\)/)
  assert.match(migration, /public\.tlc_instruction_access\(p_slug\)/)
  assert.match(migration, /\(v_access ->> 'allowed'\)::boolean, false\) is not true then\s+return null;/)
  assert.match(migration, /revoke all on function public\.instruction_document_file\(text\) from public, anon;/)
})

test('the catalog learns only whether a PDF exists', () => {
  assert.match(migration, /create or replace function public\.published_instruction_has_pdf\(p_slug text\)\s+returns boolean/)
  assert.ok(read('src/lib/instructions/detail.ts').includes('rpc("published_instruction_has_pdf"'))
})

test('server code reads the file id only through the gated function or service_role', () => {
  const files: string[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSync(new URL(dir, root), { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`
      if (entry.isDirectory()) walk(path)
      else if (/\.(ts|tsx)$/.test(entry.name)) files.push(path)
    }
  }
  walk('src')
  const direct = files.filter((path) => read(path).includes('"published_instruction_drive_file"'))
  assert.deepEqual(direct, ['src/lib/instructions/public-preview.ts'])
  assert.ok(read('src/lib/instructions/public-preview.ts').includes('createAdminClient()'))
  for (const path of [
    'src/app/api/instructions/[slug]/document/route.ts',
    'src/app/api/instructions/[slug]/download/route.ts',
    'src/app/api/admin/instructions/[instructionId]/route.ts',
  ]) {
    assert.ok(read(path).includes('rpc("instruction_document_file"'), path)
  }
})
