/** Оболочка, в которой открыт сайт: приложение ученика, приложение преподавателя/родителя или обычный браузер. */
export type AppShell = "student" | "school" | "web"

/** Метки в User-Agent. Их дописывает нативное приложение (`android.appendUserAgent` в Capacitor). */
export const STUDENT_SHELL_UA = "BrickStudioStudent"
export const SCHOOL_SHELL_UA = "BrickStudioSchool"

export function detectAppShell(userAgent: string | null | undefined): AppShell {
  const ua = userAgent ?? ""
  if (ua.includes(STUDENT_SHELL_UA)) return "student"
  if (ua.includes(SCHOOL_SHELL_UA)) return "school"
  return "web"
}

const under = (path: string, bases: readonly string[]) =>
  bases.some((base) => path === base || path.startsWith(`${base}/`))

// Ученику нужна страница «Школа и коды» (ввод кода школы), остальное учительское ему не нужно.
const STUDENT_HIDDEN = ["/teacher/students", "/teacher/roadmap", "/teacher/lesson", "/admin"]
const SCHOOL_HIDDEN = ["/editor", "/projects", "/map", "/battle-pass", "/display-camera"]

export const SHELL_HOME: Record<Exclude<AppShell, "web">, string> = {
  student: "/map",
  school: "/teacher/students",
}

/** Куда увести с маршрута, которого в этой оболочке нет. `null`, если маршрут открыт. Браузер видит всё. */
export function shellRedirect(shell: AppShell, path: string): string | null {
  if (shell === "student" && under(path, STUDENT_HIDDEN)) return SHELL_HOME.student
  if (shell === "school" && under(path, SCHOOL_HIDDEN)) return SHELL_HOME.school
  return null
}
