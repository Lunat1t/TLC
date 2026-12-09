"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BookOpen,
  CreditCard,
  FolderOpen,
  GraduationCap,
  KeyRound,
  LogIn,
  LogOut,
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

/** Куда ведёт «Начать урок»: учитель собирает группу, ученик выбирает робота. */
function lessonTarget(role: string | null): { href: string; label: string } | null {
  if (role === "teacher") return { href: "/teacher/students", label: "Начать урок" }
  if (role === "student") return { href: "/instructions", label: "Начать урок" }
  return null
}

export function GameHud({
  onSignOut,
  signOutBusy,
}: {
  onSignOut: () => void
  signOutBusy: boolean
}): ReactNode {
  const path = usePathname()
  const access = useAccess()
  const warm = useRouteWarmup()
  const { settings } = useWorkspaceSettings()
  const reduced = useReducedMotion()
  const progress = useAccountProgress()

  const [menuOpen, setMenuOpen] = useState(false)
  const menuRoot = useRef<HTMLDivElement>(null)
  const menuTrigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setMenuOpen(false)
  }, [path])

  useEffect(() => {
    if (!menuOpen) return
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !menuRoot.current?.contains(event.target)) setMenuOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault()
        setMenuOpen(false)
        menuTrigger.current?.focus()
      }
    }
    document.addEventListener("pointerdown", dismiss)
    document.addEventListener("keydown", escape)
    return () => {
      document.removeEventListener("pointerdown", dismiss)
      document.removeEventListener("keydown", escape)
    }
  }, [menuOpen])

  const sections = [
    ...getVisibleMainNavTabs({ userId: access.userId, role: access.role }),
    ...getExtraNavPages({
      role: access.role,
      canPublish: access.canPublish,
      canManageSchool: access.canManageSchool,
      guest: !access.userId,
    }),
  ]
  const lesson = access.userId ? lessonTarget(access.role) : null

  const nickname = access.profile?.nickname || "Аккаунт"
  const roleLabel = getRoleLabel(access.role, access.isAdmin)
  const avatarBg = access.profile?.avatar?.bodyColor || "#ff8a3d"
  const avatarInitial = nickname.trim().slice(0, 1).toUpperCase() || "B"
  const settingsActive = isNavPathActive(path, "/settings")

  return (
    <div className="hud" aria-label="Панель управления">
      <div ref={menuRoot} className="hud-corner hud-tl">
        {access.userId ? (
          <>
            <button
              ref={menuTrigger}
              type="button"
              className="hud-profile"
              aria-label={`Профиль: ${nickname}. Разделы`}
              aria-expanded={menuOpen}
              aria-controls="hud-menu"
              aria-haspopup="menu"
              onClick={() => setMenuOpen((value) => !value)}
            >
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
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  id="hud-menu"
                  role="menu"
                  aria-label="Разделы"
                  className="hud-menu"
                  initial={reduced ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
                  transition={reduced ? { duration: 0 } : { duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                >
                  {sections.map((item) => {
                    const Icon = ICONS[item.iconKey] ?? GraduationCap
                    const active = isNavPathActive(path, item.path)
                    return (
                      <Link
                        key={item.path}
                        href={item.path}
                        role="menuitem"
                        className="hud-menu-item"
                        aria-current={active ? "page" : undefined}
                        onPointerEnter={() => warm(item.path)}
                        onClick={() => setMenuOpen(false)}
                      >
                        <Icon size={18} aria-hidden="true" />
                        <span>{item.label}</span>
                      </Link>
                    )
                  })}
                  <button
                    type="button"
                    role="menuitem"
                    className="hud-menu-item is-danger"
                    disabled={signOutBusy}
                    onClick={onSignOut}
                  >
                    <LogOut size={18} aria-hidden="true" />
                    <span>{signOutBusy ? "Сохраняем…" : "Выйти"}</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </>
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
      </div>

      {access.userId && (
        <div className="hud-corner hud-tr">
          <Link
            href="/settings"
            className="hud-round"
            aria-label="Настройки"
            title="Настройки"
            aria-current={settingsActive ? "page" : undefined}
            onPointerEnter={() => warm("/settings")}
          >
            <Settings size={22} aria-hidden="true" />
          </Link>
        </div>
      )}

      {progress && (
        <Link
          href="/map"
          className="hud-corner hud-bl hud-rank"
          aria-label={`Ранг ${rankNames[progress.rank]}, опыта ${progress.points}${
            progress.nextThreshold !== null ? ` из ${progress.nextThreshold}` : ""
          }. Открыть роадмап`}
          onPointerEnter={() => warm("/map")}
        >
          <RankIcon index={progress.rank} size={44} />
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
      )}

      {lesson && (
        <div className="hud-corner hud-br">
          <Link href={lesson.href} className="hud-btn hud-btn-main hud-go" onPointerEnter={() => warm(lesson.href)}>
            <Play size={20} aria-hidden="true" />
            <span>{lesson.label}</span>
          </Link>
        </div>
      )}
    </div>
  )
}
