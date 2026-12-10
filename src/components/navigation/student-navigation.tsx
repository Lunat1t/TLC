"use client"

import { useCallback, useEffect, useRef, type CSSProperties, type ReactNode } from "react"
import { usePathname } from "next/navigation"
import { useAccess } from "@/components/auth/access-provider"
import { PresenceHeartbeat } from "@/components/play/presence-heartbeat"
import { useWorkspaceSettings } from "@/components/lab/workspace-settings"
import { GameHud } from "@/components/hud/game-hud"
import { isNavigableAppPath } from "@/lib/navigation-shell"
import { NavigationTransitionContext } from "./navigation-transition"
import "./navigation-shell.css"

export function StudentNavigation({ children }: { children: ReactNode }) {
  const path = usePathname()
  const access = useAccess()
  const { settings } = useWorkspaceSettings()

  const lastCommittedPathRef = useRef<string | null>(null)
  const getPrevPath = useCallback(() => lastCommittedPathRef.current, [])
  useEffect(() => {
    lastCommittedPathRef.current = path
  }, [path])

  const preferences = path === "/settings"
  const appPage = isNavigableAppPath(path)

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
        {appPage && <GameHud />}

        <div className="os-content">
          {appPage && !preferences ? (
            <div className="workshop-section">
              <div className="workshop-section-body">{children}</div>
            </div>
          ) : (
            children
          )}
          {access.role === "student" && <PresenceHeartbeat />}
        </div>
      </div>
    </NavigationTransitionContext.Provider>
  )
}
