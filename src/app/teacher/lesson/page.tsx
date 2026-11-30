import { redirect } from "next/navigation"

/** Урок объединён со страницей «Ученики»; старые ссылки и закладки ведут туда. */
export default function TeacherLessonPage() {
  redirect("/teacher/students")
}
