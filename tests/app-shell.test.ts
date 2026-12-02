import assert from 'node:assert/strict'
import test from 'node:test'
import { detectAppShell, shellRedirect } from '../src/lib/app-shell.ts'

test('оболочка определяется по метке в User-Agent', () => {
  assert.equal(detectAppShell('Mozilla/5.0 (Linux; Android 14) BrickStudioStudent/1'), 'student')
  assert.equal(detectAppShell('Mozilla/5.0 BrickStudioSchool/1'), 'school')
  assert.equal(detectAppShell('Mozilla/5.0 (X11; Linux x86_64) Chrome/120'), 'web')
  assert.equal(detectAppShell(null), 'web')
  assert.equal(detectAppShell(undefined), 'web')
})

test('приложение ученика скрывает учительские страницы, но оставляет ввод кода школы', () => {
  for (const path of ['/teacher/students', '/teacher/roadmap', '/teacher/lesson/x', '/admin/instructions/drive']) {
    assert.equal(shellRedirect('student', path), '/map', path)
  }
  for (const path of ['/map', '/editor', '/projects', '/teacher/school', '/join', '/teacher/studentsX']) {
    assert.equal(shellRedirect('student', path), null, path)
  }
})

test('приложение преподавателя скрывает редактор и роадмап ученика', () => {
  for (const path of ['/editor', '/projects', '/map', '/battle-pass', '/display-camera']) {
    assert.equal(shellRedirect('school', path), '/teacher/students', path)
  }
  for (const path of ['/teacher/students', '/teacher/school', '/settings', '/instructions', '/link-student']) {
    assert.equal(shellRedirect('school', path), null, path)
  }
})

test('обычный браузер видит все страницы', () => {
  for (const path of ['/editor', '/teacher/students', '/map', '/admin']) {
    assert.equal(shellRedirect('web', path), null, path)
  }
})
