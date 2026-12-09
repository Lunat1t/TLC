"use client"

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { usePathname, useRouter } from "next/navigation"
import { useAccess } from "@/components/auth/access-provider"
import { LessonInvite } from "@/components/class/lesson-invite"
import { useAccountWorkspace } from "@/components/lab/account-workspace"
import { useWorkspaceSettings } from "@/components/lab/workspace-settings"
import { GameHud } from "@/components/hud/game-hud"
import { signOutFromSupabase } from "@/lib/auth"
import { isNavigableAppPath } from "@/lib/navigation-shell"
import { NavigationTransitionContext } from "./navigation-transition"
import "./navigation-shell.css"

export function StudentNavigation({ children }: { children: ReactNode }) {
  const path = usePathname()
  const router = useRouter()
  const access = useAccess()
  const workspace = useAccountWorkspace()
  const { settings } = useWorkspaceSettings()
  const [signOutBusy, setSignOutBusy] = useState(false)

  const lastCommittedPathRef = useRef<string | null>(null)
  const getPrevPath = useCallback(() => lastCommittedPathRef.current, [])
  useEffect(() => {
    lastCommittedPathRef.current = path
  }, [path])

  const preferences = path === "/settings"
  const appPage = isNavigableAppPath(path)

  async function handleSignOut() {
    if (signOutBusy) return
    setSignOutBusy(true)
    try {
      const flushed = await workspace.flush(60_000)
      if (!flushed.ok) {
        const confirmed = window.confirm(
          `${flushed.message || "Не удалось сохранить все изменения в облако."}\n\nНеотправленные изменения останутся в этом браузере. Выйти из аккаунта?`
        )
        if (!confirmed) return
      }
      await signOutFromSupabase(localStorage)
      router.replace("/login")
      router.refresh()
    } finally {
      setSignOutBusy(false)
    }
  }

  const rootStyle: CSSProperties = {
    "--workspace-background": "var(--bs-bg)",
  } as CSSProperties

  return (
    <NavigationTransitionContext.Provider
      value={{ getPrevPath, currentPath: path, appPage }}
    >
      <div
        data-theme="light"
        data-background={settings.background}
        style={rootStyle}
        className={`tlc-os${preferences ? " is-preferences" : ""}${
          appPage ? " is-app" : " is-public"
        }`}
      >
        {appPage && <GameHud onSignOut={() => void handleSignOut()} signOutBusy={signOutBusy} />}

        <div className="os-content">
          {appPage && !preferences ? (
            <div className="workshop-section">
              <div className="workshop-section-body">{children}</div>
            </div>
          ) : (
            children
          )}
          {appPage && access.role === "student" && <LessonInvite />}
        </div>
      </div>
    </NavigationTransitionContext.Provider>
  )
}
