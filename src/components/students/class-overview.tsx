"use client"

import { useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Lightbulb, Trophy } from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { SubscriptionGate } from "@/components/billing/subscription-gate"
import { RankIcon } from "@/components/roadmap/rank-icon"
import { buildLeaderboard } from "@/lib/class-board"
import { rankNames } from "@/lib/student-level"
import { ClassRibbon } from "./class-ribbon"
import { useClassOverview, type ClassRow } from "./use-class-overview"
import "@/components/roadmap/roadmap.css"
import "./class-overview.css"

/** Страница «Класс»: лента рангов всего класса и таблица лидеров. Открывается плашкой «Класс» в углу HUD учителя. */
export function ClassOverview() {
  const router = useRouter()
  const { ready, userId, role, isAdmin, canManageSchool, error: accessError, refreshProfile } = useAccess()
  const allowed = Boolean(userId && (role === "teacher" || isAdmin))
  const entitled = allowed && (canManageSchool || isAdmin)
  const { rows, total, loading, error, reload } = useClassOverview(ready && entitled)
  const online = rows.filter((row) => row.online).length

  useEffect(() => {
    if (!ready || allowed || accessError) return
    router.replace(userId ? "/dashboard" : "/login?next=/teacher/class")
  }, [accessError, allowed, ready, router, userId])

  if (!ready || (!allowed && !accessError)) {
    return <main className="rm-page"><div className="rm-shell"><div className="rm-empty" role="status">Проверяем доступ…</div></div></main>
  }
  if (accessError) {
    return (
      <main className="rm-page">
        <div className="rm-shell">
          <div className="rm-empty" role="alert">
            <p>Не удалось проверить доступ.</p>
            <button type="button" className="rm-btn-primary" onClick={() => void refreshProfile()}>Повторить</button>
          </div>
        </div>
      </main>
    )
  }
  if (!entitled) {
    return (
      <main className="rm-page">
        <SubscriptionGate title="Класс" description="Лента класса и таблица лидеров доступны по подписке Plus или Pro." userId={userId} nextPath="/teacher/class" />
      </main>
    )
  }

  return (
    <main className="rm-page">
      <div className="rm-shell co-shell">
        <div className="co-head">
          <h1>Класс{total > 0 ? ` · ${total}` : ""}{online > 0 ? ` · в сети ${online}` : ""}</h1>
          <Link href="/teacher/students" className="rm-btn-secondary">Ученики и зачёты</Link>
        </div>

        {error && (
          <div className="rm-banner is-error" role="alert">
            {error} <button type="button" className="rm-btn-secondary" onClick={() => void reload()}>Повторить</button>
          </div>
        )}
        {loading ? (
          <div className="rm-empty" role="status">Собираем класс…</div>
        ) : rows.length === 0 ? (
          !error && <div className="rm-empty">В классе пока нет учеников. Добавьте их кодом школы.</div>
        ) : (
          <>
            <ClassRibbon students={rows.map((row) => ({ id: row.id, name: row.name, points: row.points, rank: row.rank, online: row.online }))} />

            <ClassBoard rows={rows} />
          </>
        )}
      </div>
    </main>
  )
}

/** Таблица лидеров: больше очков выше, у равных общее место, первая тройка крупнее. */
export function ClassBoard({ rows }: { rows: ClassRow[] }) {
  const board = useMemo(() => buildLeaderboard(rows), [rows])
  return (
    <section className="co-board" aria-label="Таблица лидеров">
      <h2><Trophy size={22} aria-hidden="true" /> Таблица лидеров</h2>
      <ol>
        {board.map(({ entry: row, place }) => {
          return (
            <li key={row.id} className={`co-row${place <= 3 ? ` is-top is-p${place}` : ""}`}>
              <span className="co-place" aria-label={`Место ${place}`}>{place}</span>
              <span className="co-name">
                <strong>{row.name}</strong>
                {row.group && <small>{row.group}</small>}
              </span>
              {row.online && <span className="co-online">в сети</span>}
              <span className="co-rank"><RankIcon index={row.rank} size={30} /><span>{rankNames[row.rank]}</span></span>
              <span className="co-know" title="Знание: очки за тесты"><Lightbulb size={16} aria-hidden="true" />{row.knowledge}</span>
              <b className="co-points">{row.points}<small>очк.</small></b>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
