"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  ArrowLeft,
  BookOpen,
  CreditCard,
  FolderOpen,
  GraduationCap,
  Trophy,
  Home,
  KeyRound,
  Lightbulb,
  LogIn,
  Map,
  Menu,
  Play,
  Settings,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { useRouteWarmup } from "@/components/auth/app-startup"
import { useWorkspaceSettings } from "@/components/lab/workspace-settings"
import { ModeSwitch } from "@/components/play/mode-switch"
import { useKit } from "@/components/home/use-kit"
import { kitInfo, kitLessonHref, type KitId } from "@/lib/kits"
import { RankIcon } from "@/components/roadmap/rank-icon"
import {
  getExtraNavPages,
  getRoleLabel,
  getTopbarBrandTarget,
  getVisibleMainNavTabs,
  isNavPathActive,
  type NavIconKey,
} from "@/lib/navigation-shell"
import { normalizeCardColor } from "@/lib/id-card-colors"
import { rankNames } from "@/lib/student-level"
import { IdCardDialog } from "@/components/profile/id-card-dialog"
import { useIdCardEditor } from "@/components/profile/use-id-card-editor"
import { MiniCard, type IdCardData } from "@/components/profile/id-card"
import { useAccountProgress } from "./use-account-progress"
import { useClassSummary } from "@/components/students/use-class-overview"
import "./game-hud.css"

const ICONS: Partial<Record<NavIconKey, LucideIcon>> = {
  projects: FolderOpen,
  map: Map,
  "battle-pass": Sparkles,
  settings: Settings,
  students: Users,
  instructions: BookOpen,
  billing: CreditCard,
  school: KeyRound,
  quizzes: Lightbulb,
}

/** Короткие подписи для боковых кнопок; полное название остаётся в aria-label. */
const SHORT_LABELS: Record<string, string> = {
  "/billing": "Тарифы",
  "/teacher/school": "Школа",
  "/teacher/students": "Ученики",
  "/teacher/class": "Класс",
  "/teacher/quizzes": "Квизы",
  "/settings": "Настройки",
}

/** Куда ведёт главная кнопка: ученик начинает игру и получает колоду, учитель смотрит учеников онлайн. */
function lessonTarget(role: string | null, kit: KitId): { href: string; label: string; modes: boolean } | null {
  if (role === "teacher") return { href: "/teacher/students", label: "Ученики онлайн", modes: false }
  if (role === "student") return { href: kitLessonHref(kit), label: "Начать урок", modes: kitInfo(kit).ready }
  return null
}

export function GameHud(): ReactNode {
  const path = usePathname()
  const router = useRouter()
  const access = useAccess()
  const warm = useRouteWarmup()
  const { settings } = useWorkspaceSettings()
  const progress = useAccountProgress()
  const kit = useKit()
  const classSummary = useClassSummary(access.role === "teacher" && Boolean(access.userId))
  const home = getTopbarBrandTarget({ userId: access.userId, role: access.role }).href
  const onHome = path === home

  const tabs = getVisibleMainNavTabs({ userId: access.userId, role: access.role })
  const extras = getExtraNavPages({
    role: access.role,
    canPublish: access.canPublish,
    canManageSchool: access.canManageSchool,
    guest: !access.userId,
  })
  // Инструкции открываются режимом «Песочница», отдельной кнопки у них нет.
  const menuItems: { path: string; label: string; iconKey: NavIconKey }[] = [
    { path: "/settings", label: "Настройки", iconKey: "settings" },
    ...extras.filter((item) => item.path !== "/instructions"),
  ]
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menuOpen) return
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") setMenuOpen(false)
      } else if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener("pointerdown", close)
    document.addEventListener("keydown", close)
    return () => {
      document.removeEventListener("pointerdown", close)
      document.removeEventListener("keydown", close)
    }
  }, [menuOpen])
  useEffect(() => setMenuOpen(false), [path])
  const lesson = access.userId ? lessonTarget(access.role, kit) : null

  const nickname = access.profile?.nickname || "Аккаунт"
  const roleLabel = getRoleLabel(access.role, access.isAdmin)
  const avatarBg = access.profile?.avatar?.bodyColor || "#ff8a3d"
  const [cardOpen, setCardOpen] = useState(false)
  const cardEditor = useIdCardEditor()
  const cardData: IdCardData = {
    nickname,
    roleLabel,
    color: avatarBg,
    photo: settings.profilePhoto || null,
    progress,
    cardColor: normalizeCardColor(settings.cardColor),
  }

  function goBack() {
    if (window.history.length > 1) router.back()
    else router.push(home)
  }

  function renderTiles(items: typeof tabs) {
    if (items.length === 0) return null
    return (
      <nav className="hud-side" aria-label="Разделы">
        {items.map((item) => {
          const Icon = ICONS[item.iconKey] ?? GraduationCap
          return (
            <Link
              key={item.path}
              href={item.path}
              className="hud-tile"
              data-icon={item.iconKey}
              aria-label={item.label}
              title={item.label}
              aria-current={isNavPathActive(path, item.path) ? "page" : undefined}
              onPointerEnter={() => warm(item.path)}
            >
              <Icon size={36} aria-hidden="true" />
              <span>{SHORT_LABELS[item.path] ?? item.label}</span>
            </Link>
          )
        })}
      </nav>
    )
  }

  if (!onHome) {
    return (
      <div className="hud hud-nav-only" aria-label="Навигация">
        <button type="button" className="hud-icon hud-back" aria-label="Назад" title="Назад" onClick={goBack}>
          <ArrowLeft size={30} aria-hidden="true" />
          <span>Назад</span>
        </button>
        <Link
          href={home}
          className="hud-icon hud-home"
          aria-label="Домой"
          title="Домой"
          onPointerEnter={() => warm(home)}
        >
          <Home size={30} aria-hidden="true" />
          <span>Домой</span>
        </Link>
        {/* Сюда страница кладёт свою панель (например, фильтры каталога инструкций). */}
        <div id="hud-slot" className="hud-slot" />
      </div>
    )
  }

  return (
    <div className="hud hud-full" aria-label="Панель управления">
      {cardOpen && <IdCardDialog data={cardData} editor={cardEditor} onClose={() => setCardOpen(false)} />}
      <div className="hud-col hud-left">
        {access.userId ? (
          <button
            type="button"
            className="hud-profile"
            aria-label={`ID-карта: ${nickname}`}
            aria-haspopup="dialog"
            onClick={() => setCardOpen(true)}
          >
            <MiniCard data={cardData} />
          </button>
        ) : (
          <div className="hud-guest">
            <Link href="/register" className="hud-btn hud-btn-soft" onPointerEnter={() => warm("/register")}>
              Регистрация
            </Link>
            <Link href="/login" className="hud-btn hud-btn-main" onPointerEnter={() => warm("/login")}>
              <LogIn size={16} aria-hidden="true" />
              <span>Войти</span>
            </Link>
          </div>
        )}

        {renderTiles(tabs)}

        {progress ? (
          <Link
            href="/ranks"
            className="hud-rank"
            aria-label={`Ранг ${rankNames[progress.rank]}, опыта ${progress.points}${
              progress.nextThreshold !== null ? ` из ${progress.nextThreshold}` : ""
            }. Открыть ленту рангов`}
            onPointerEnter={() => warm("/ranks")}
          >
            <RankIcon index={progress.rank} size={48} />
            <span className="hud-rank-body">
              <strong>{rankNames[progress.rank]}</strong>
              <span className="hud-bar" aria-hidden="true">
                <i style={{ width: `${Math.round(progress.fill * 100)}%` }} />
              </span>
              <small>
                {progress.points}
                {progress.nextThreshold !== null && ` / ${progress.nextThreshold}`} опыта
              </small>
            </span>
          </Link>
        ) : access.role === "teacher" && access.userId ? (
          <Link
            href="/teacher/class"
            className="hud-rank hud-class"
            aria-label={`Класс${classSummary ? `: учеников ${classSummary.total}, в сети ${classSummary.online}` : ""}. Лента класса и таблица лидеров`}
            onPointerEnter={() => warm("/teacher/class")}
          >
            <Trophy size={48} aria-hidden="true" style={{ color: "var(--rank-3-ink)" }} />
            <span className="hud-rank-body">
              <strong>Класс</strong>
              <span className="hud-bar" aria-hidden="true">
                <i style={{ width: `${classSummary && classSummary.total > 0 ? Math.round((classSummary.online / classSummary.total) * 100) : 0}%` }} />
              </span>
              <small>{classSummary ? `Учеников ${classSummary.total}, в сети ${classSummary.online}` : "Лента и лидеры"}</small>
            </span>
          </Link>
        ) : (
          <span aria-hidden="true" />
        )}
      </div>

      <div className="hud-col hud-right">
        {access.userId ? (
          <div className="hud-menu" ref={menuRef}>
            <button
              type="button"
              className="hud-round"
              aria-label="Меню"
              title="Меню"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <Menu size={32} aria-hidden="true" />
              <span>Меню</span>
            </button>
            {menuOpen && (
              <div className="hud-menu-list" role="menu" aria-label="Меню">
                {menuItems.map((item) => {
                  const Icon = ICONS[item.iconKey] ?? GraduationCap
                  return (
                    <Link
                      key={item.path}
                      href={item.path}
                      role="menuitem"
                      className="hud-menu-item"
                      data-icon={item.iconKey}
                      aria-current={isNavPathActive(path, item.path) ? "page" : undefined}
                      onPointerEnter={() => warm(item.path)}
                    >
                      <Icon size={22} aria-hidden="true" />
                      <span>{SHORT_LABELS[item.path] ?? item.label}</span>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          <span aria-hidden="true" />
        )}

        {lesson ? (
          <div className="hud-go-row">
            {lesson.modes && <ModeSwitch />}
            <Link href={lesson.href} className="hud-btn hud-btn-main hud-go" onPointerEnter={() => warm(lesson.href)}>
              <Play size={24} aria-hidden="true" />
              <span>{lesson.label}</span>
            </Link>
          </div>
        ) : (
          <span aria-hidden="true" />
        )}
      </div>
    </div>
  )
}
