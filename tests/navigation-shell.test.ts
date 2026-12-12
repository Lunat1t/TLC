import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MAIN_NAV_TABS,
  getExtraNavPages,
  getRoleLabel,
  getTopbarBrandTarget,
  getVisibleMainNavTabs,
  getRouteTransitionDirection,
  isNavPathActive,
  isNavigableAppPath,
  shouldShowMainNavTabs,
} from '../src/lib/navigation-shell.ts'

test('main top bar tabs match agreed routes and labels without battle-pass', () => {
  assert.deepEqual(
    MAIN_NAV_TABS.map((t) => [t.path, t.label]),
    [
      ['/map', 'Роадмап'],
      ['/projects', 'Программы'],
    ]
  )
})

test('top bar visibility covers app pages and excludes editor/auth/public', () => {
  for (const path of [
    '/home',
    '/projects',
    '/map',
    '/battle-pass',
    '/settings',
    '/instructions',
    '/instructions/123',
    '/teacher/roadmap',
    '/admin/instructions/drive',
    '/link-student',
    '/billing',
    '/join',
    '/teacher/school',
  ]) {
    assert.equal(isNavigableAppPath(path), true, path)
  }

  for (const path of ['/', '/editor', '/login', '/register', '/trial', '/display-camera']) {
    assert.equal(isNavigableAppPath(path), false, path)
  }
})

test('plus menu filters extra pages by role and permissions', () => {
  assert.deepEqual(
    getExtraNavPages({ role: 'student', canPublish: false }).map((p) => p.path),
    ['/instructions', '/billing', '/teacher/school']
  )
  assert.deepEqual(
    getExtraNavPages({ role: 'teacher', canPublish: true, canManageSchool: true }).map((p) => p.path),
    ['/instructions', '/billing', '/teacher/school']
  )
  // Не преподаватель, но управляет школой (например, владелец): «Ученики» в меню.
  assert.deepEqual(
    getExtraNavPages({ role: 'student', canPublish: false, canManageSchool: true }).map((p) => p.path),
    ['/instructions', '/billing', '/teacher/school', '/teacher/students']
  )
  assert.deepEqual(
    getExtraNavPages({ role: 'parent', canPublish: false }).map((p) => p.path),
    []
  )
  assert.deepEqual(
    getExtraNavPages({ role: null, canPublish: false }).map((p) => p.path),
    []
  )
  assert.deepEqual(
    getExtraNavPages({ role: null, canPublish: false, guest: true }).map((p) => p.path),
    ['/instructions']
  )
  assert.deepEqual(
    getExtraNavPages({ role: 'parent', canPublish: true, canManageSchool: true }).map((p) => [p.path, p.label]),
    [
      ['/teacher/school', 'Школа и коды'],
      ['/teacher/students', 'Ученики'],
    ]
  )
})

test('route transition direction follows ordered tabs and handles subroutes cleanly', () => {
  assert.equal(getRouteTransitionDirection(null, '/map'), 0)
  assert.equal(getRouteTransitionDirection('/map', '/map'), 0)
  assert.equal(getRouteTransitionDirection('/map', '/projects'), 1)
  assert.equal(getRouteTransitionDirection('/map', '/settings'), 1)
  assert.equal(getRouteTransitionDirection('/settings', '/map'), -1)
  assert.equal(getRouteTransitionDirection('/instructions', '/instructions/item-1'), 0)
  assert.equal(getRouteTransitionDirection('/map', '/instructions/item-1'), 1)
  assert.equal(getRouteTransitionDirection('/unknown', '/map'), 0)
})

test('active path matching and role labels work for subroutes and roles', () => {
  assert.equal(isNavPathActive('/instructions/abc', '/instructions'), true)
  assert.equal(isNavPathActive('/projects', '/map'), false)
  assert.equal(getRoleLabel('student', false), 'Ученик')
  assert.equal(getRoleLabel('teacher', false), 'Учитель')
  assert.equal(getRoleLabel('parent', false), 'Родитель')
  assert.equal(getRoleLabel('student', true), 'Администратор')
  assert.equal(getRoleLabel(null, false), 'Аккаунт')
})

test('topbar filters workspace tabs and brand target for guest, parent, and student/teacher users', () => {
  assert.equal(shouldShowMainNavTabs('student'), true)
  assert.equal(shouldShowMainNavTabs('teacher'), true)
  assert.equal(shouldShowMainNavTabs('parent'), false)
  assert.equal(shouldShowMainNavTabs(null), false)

  assert.deepEqual(
    getVisibleMainNavTabs({ userId: null, role: null }).map((t) => t.path),
    ['/projects']
  )
  assert.deepEqual(
    getVisibleMainNavTabs({ userId: 'u1', role: 'student' }).map((t) => t.path),
    ['/map', '/projects']
  )
  assert.deepEqual(
    getVisibleMainNavTabs({ userId: 'u2', role: 'teacher' }).map((t) => t.path),
    ['/teacher/students', '/teacher/instructions', '/map', '/projects']
  )
  assert.deepEqual(
    getVisibleMainNavTabs({ userId: 'u3', role: 'parent' }).map((t) => t.path),
    []
  )
  assert.deepEqual(
    getVisibleMainNavTabs({ userId: 'u4', role: null }).map((t) => t.path),
    []
  )

  assert.equal(getTopbarBrandTarget({ userId: 'u1', role: 'student' }).href, '/home')
  assert.equal(getTopbarBrandTarget({ userId: 'u2', role: 'teacher' }).href, '/home')
  assert.equal(getTopbarBrandTarget({ userId: 'u3', role: 'parent' }).href, '/settings')
  assert.equal(getTopbarBrandTarget({ userId: 'u4', role: null }).href, '/settings')
  assert.equal(getTopbarBrandTarget({ userId: null, role: null }).href, '/home')
})
