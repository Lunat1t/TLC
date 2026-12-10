import { redirect } from "next/navigation"

// Старый адрес главной. Гостя в проекты отправляет middleware, сюда он обычно не доходит.
export default function DashboardPage() {
  redirect("/home")
}
