"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  ArrowLeft,
  BookOpen,
  CreditCard,
  FolderOpen,
  GraduationCap,
  Home,
  KeyRound,
  LogIn,
  Map,
  Play,
  Settings,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { useRouteWarmup } from "@/components/auth/app-startup"
import { useWorkspaceSettings } from "@/components/lab/workspace-settings"
import { RankIcon } from "@/components/roadmap/rank-icon"
import {
  getExtraNavPages,
  getRoleLabel,
  getTopbarBrandTarget,
  getVisibleMainNavTabs,
  isNavPathActive,
  type NavIconKey,
} from "@/lib/navigation-shell"
import { rankNames } from "@/lib/student-level"
import { useAccountProgress } from "./use-account-progress"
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
}

/** Короткие подписи для боковых кнопок; полное название остаётся в aria-label. */
const SHORT_LABELS: Record<string, string> = {
  "/billing": "Тарифы",
  "/teacher/school": "Школа",
  "/teacher/students": "Ученики",
}

/** Куда ведёт «Начать урок»: учитель собирает группу, ученик выбирает робота. */
function lessonTarget(role: string | null): { href: string; label: string } | null {
  if (role === "teacher") return { href: "/teacher/students", label: "Начать урок" }
  if (role === "student") return { href: "/instructions", label: "Начать урок" }
  return null
}

export function GameHud(): ReactNode {
  const path = usePathname()
  const router = useRouter()
  const access = useAccess()
  const warm = useRouteWarmup()
  const { settings } = useWorkspaceSettings()
  const progress = useAccountProgress()
  const home = getTopbarBrandTarget({ userId: access.userId, role: access.role }).href
  const onHome = path === home

  const tabs = getVisibleMainNavTabs({ userId: access.userId, role: access.role })
  const extras = getExtraNavPages({
    role: access.role,
    canPublish: access.canPublish,
    canManageSchool: access.canManageSchool,
    guest: !access.userId,
  })
  const lesson = access.userId ? lessonTarget(access.role) : null

  const nickname = access.profile?.nickname || "Аккаунт"
  const roleLabel = getRoleLabel(access.role, access.isAdmin)
  const avatarBg = access.profile?.avatar?.bodyColor || "#ff8a3d"
  const avatarInitial = nickname.trim().slice(0, 1).toUpperCase() || "B"
  const settingsActive = isNavPathActive(path, "/settings")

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
      </div>
    )
  }

  return (
    <div className="hud hud-full" aria-label="Панель управления">
      <div className="hud-col hud-left">
        {access.userId ? (
          <div className="hud-profile" aria-label={`Профиль: ${nickname}`}>
            <span
              className="hud-avatar"
              style={settings.profilePhoto ? undefined : { background: avatarBg }}
              aria-hidden="true"
            >
              {settings.profilePhoto ? <img src={settings.profilePhoto} alt="" /> : avatarInitial}
            </span>
            <span className="hud-profile-meta">
              <strong>{nickname}</strong>
              <small>{roleLabel}</small>
            </span>
          </div>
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
            href="/map"
            className="hud-rank"
            aria-label={`Ранг ${rankNames[progress.rank]}, опыта ${progress.points}${
              progress.nextThreshold !== null ? ` из ${progress.nextThreshold}` : ""
            }. Открыть роадмап`}
            onPointerEnter={() => warm("/map")}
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
        ) : (
          <span aria-hidden="true" />
        )}
      </div>

      <div className="hud-col hud-right">
        {access.userId ? (
          <Link
            href="/settings"
            className="hud-round"
            aria-label="Настройки"
            title="Настройки"
            aria-current={settingsActive ? "page" : undefined}
            onPointerEnter={() => warm("/settings")}
          >
            <Settings size={32} aria-hidden="true" />
            <span>Настройки</span>
          </Link>
        ) : (
          <span aria-hidden="true" />
        )}

        {renderTiles(extras)}

        {lesson ? (
          <Link href={lesson.href} className="hud-btn hud-btn-main hud-go" onPointerEnter={() => warm(lesson.href)}>
            <Play size={24} aria-hidden="true" />
            <span>{lesson.label}</span>
          </Link>
        ) : (
          <span aria-hidden="true" />
        )}
      </div>
    </div>
  )
}
