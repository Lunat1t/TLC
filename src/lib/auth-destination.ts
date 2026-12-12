/** Главный экран для ученика, преподавателя и гостя; родителя middleware отправляет в настройки раньше. */
export function homePath(_userId?: string | null, _role?: string | null) {
  return "/home"
}

export function afterLoginPath(value: string | null) {
  if (!value?.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/dashboard"

  const path = new URL(value, "https://studio.invalid")
  if (path.origin !== "https://studio.invalid") return "/dashboard"
  if (
    [
      "/home",
      "/map",
      "/play",
      "/dashboard",
      "/editor",
      "/instructions",
      "/admin/instructions/drive",
      "/settings",
      "/billing",
      "/join",
      "/teacher/school",
      "/teacher/roadmap",
      "/teacher/students",
      "/teacher/class",
    ].includes(path.pathname) ||
    path.pathname.startsWith("/instructions/")
  ) {
    return path.pathname + path.search
  }
  return "/dashboard"
}

export interface MiddlewareRouteInfo {
  registerPage: boolean
  loginPage: boolean
  uploadPage: boolean
  teacherRoadmapPage: boolean
  teacherSchoolPage: boolean
  teacherStudentsPage: boolean
  guestWorkspacePage: boolean
  authRequiredPage: boolean
  protectedPage: boolean
}

export function classifyMiddlewareRoute(path: string, search = ""): MiddlewareRouteInfo {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search)
  const registerPage = path === "/register" && !params.has("student")
  const loginPage = path === "/login"
  const uploadPage = path === "/admin/instructions/drive"
  const teacherRoadmapPage = path === "/teacher/roadmap" || path.startsWith("/teacher/roadmap/")
  const teacherSchoolPage = path === "/teacher/school" || path.startsWith("/teacher/school/")
  const teacherStudentsPage =
    path === "/teacher/students" || path.startsWith("/teacher/students/") || path === "/teacher/class" || path.startsWith("/teacher/class/")
  const guestWorkspacePage =
    path === "/dashboard" || path === "/home" || path === "/editor" || path === "/billing" || path === "/join"
  const authRequiredPage =
    path === "/map" ||
    path === "/play" ||
    uploadPage ||
    teacherRoadmapPage ||
    teacherSchoolPage ||
    teacherStudentsPage ||
    path === "/instructions" ||
    path.startsWith("/instructions/")
  return {
    registerPage,
    loginPage,
    uploadPage,
    teacherRoadmapPage,
    teacherSchoolPage,
    teacherStudentsPage,
    guestWorkspacePage,
    authRequiredPage,
    protectedPage: guestWorkspacePage || authRequiredPage,
  }
}

export function getAnonymousRedirect(path: string, search = ""): string | null {
  const { authRequiredPage } = classifyMiddlewareRoute(path, search)
  // Каталог инструкций открыт гостю для просмотра; страницы отдельных инструкций остаются закрытыми.
  if (!authRequiredPage || path === "/instructions") return null
  const next = search ? `${path}${search.startsWith("?") ? search : `?${search}`}` : path
  return `/login?${new URLSearchParams({ next })}`
}
