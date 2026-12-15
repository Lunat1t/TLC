export type NavIconKey =
  | "map"
  | "projects"
  | "battle-pass"
  | "settings"
  | "instructions"
  | "billing"
  | "school"
  | "students"
  | "quizzes"
  | "missions"

export interface NavItem {
  path: string
  label: string
  iconKey: NavIconKey
}

export const MAIN_NAV_TABS: readonly NavItem[] = [
  { path: "/projects", label: "Программы", iconKey: "projects" },
]

/**
 * Преподавателю к вкладкам ученика добавлены первые: ученики с рангами, каталог инструкций с тегами
 * и квизы со своими вопросами (кнопку «Квизы» добавил владелец, 12 декабря 2026). «Миссии» — оценки и список миссий для колеса ученика (владелец заказал режим 14 декабря 2026).
 */
export const TEACHER_NAV_TABS: readonly NavItem[] = [
  { path: "/teacher/students", label: "Ученики", iconKey: "students" },
  { path: "/teacher/instructions", label: "Инструкции", iconKey: "instructions" },
  { path: "/teacher/quizzes", label: "Квизы", iconKey: "quizzes" },
  { path: "/teacher/missions", label: "Миссии", iconKey: "missions" },
]

const TRANSITION_ROUTE_ORDER: readonly string[] = [
  "/home",
  "/map",
  "/ranks",
  "/play",
  "/season",
  "/projects",
  "/battle-pass",
  "/settings",
  "/instructions",
  "/billing",
  "/join",
  "/teacher/school",
  "/teacher/students",
  "/teacher/class",
  "/teacher/instructions",
  "/teacher/quizzes",
  "/teacher/missions",
  "/teacher/roadmap",
  "/admin/instructions/drive",
  "/link-student",
]

const APP_PAGE_PREFIXES: readonly string[] = [
  "/home",
  "/projects",
  "/map",
  "/ranks",
  "/play",
  "/season",
  "/battle-pass",
  "/settings",
  "/instructions",
  "/billing",
  "/join",
  "/teacher",
  "/admin",
  "/link-student",
]

export function isNavigableAppPath(path: string): boolean {
  return APP_PAGE_PREFIXES.some(
    (base) => path === base || path.startsWith(`${base}/`)
  )
}

export function isNavPathActive(currentPath: string, targetPath: string): boolean {
  return currentPath === targetPath || currentPath.startsWith(`${targetPath}/`)
}

export function getExtraNavPages(access: {
  role: string | null
  canPublish: boolean
  canManageSchool?: boolean
  /** Не вошёл в аккаунт: каталог инструкций открыт для просмотра. */
  guest?: boolean
}): NavItem[] {
  const { role, canPublish, canManageSchool, guest } = access
  const member = role === "student" || role === "teacher"
  const items: NavItem[] = []
  if (guest && !role) items.push({ path: "/instructions", label: "Инструкции", iconKey: "instructions" })
  if (member) {
    items.push(
      { path: "/instructions", label: "Инструкции", iconKey: "instructions" },
      { path: "/billing", label: "Тарифы и подписка", iconKey: "billing" }
    )
  }
  // Ввод кода школы живёт на этой же странице, поэтому она нужна и ученику.
  if (member || canManageSchool || canPublish) {
    items.push({ path: "/teacher/school", label: "Школа и коды", iconKey: "school" })
  }
  // Преподавателю «Ученики» открыты главной вкладкой, остальным управляющим школой — в меню.
  if (canManageSchool && role !== "teacher") {
    items.push(
      { path: "/teacher/students", label: "Ученики", iconKey: "students" }
    )
  }
  return items
}

function resolveRouteOrderIndex(path: string | null): number {
  if (!path) return -1
  return TRANSITION_ROUTE_ORDER.findIndex(
    (base) => path === base || path.startsWith(`${base}/`)
  )
}

export function getRouteTransitionDirection(
  prevPath: string | null,
  nextPath: string
): -1 | 0 | 1 {
  if (!prevPath || prevPath === nextPath) return 0
  const prevIndex = resolveRouteOrderIndex(prevPath)
  const nextIndex = resolveRouteOrderIndex(nextPath)
  if (prevIndex === -1 || nextIndex === -1 || prevIndex === nextIndex) return 0
  return nextIndex > prevIndex ? 1 : -1
}

export function shouldShowMainNavTabs(role: string | null): boolean {
  return Boolean(role && role !== "parent")
}

export function getVisibleMainNavTabs(access: {
  userId: string | null
  role: string | null
}): NavItem[] {
  if (access.role === "parent") return []
  if (access.userId && access.role === "teacher") return [...TEACHER_NAV_TABS, ...MAIN_NAV_TABS]
  if (access.userId) {
    return access.role ? [...MAIN_NAV_TABS] : []
  }
  return [...MAIN_NAV_TABS]
}

export function getTopbarBrandTarget(access: {
  userId: string | null
  role: string | null
}): { href: string; label: string } {
  if (access.role === "parent" || (access.userId && !access.role)) {
    return { href: "/settings", label: "Brick Studio — Настройки" }
  }
  return { href: "/home", label: "Brick Studio — Главная" }
}

export function getRoleLabel(role: string | null, isAdmin: boolean): string {
  if (isAdmin) return "Администратор"
  if (role === "teacher") return "Учитель"
  if (role === "student") return "Ученик"
  if (role === "parent") return "Родитель"
  return "Аккаунт"
}
