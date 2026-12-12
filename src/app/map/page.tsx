import { redirect } from "next/navigation"

/** Страница роадмапа убрана: ранги теперь на ленте рангов. Старые ссылки и закладки ведут туда. */
export default function MapPage() {
  redirect("/ranks")
}
