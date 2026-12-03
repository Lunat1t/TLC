"use client"

import * as React from "react"
import { Download } from "lucide-react"

type InstallPromptEvent = Event & { prompt: () => Promise<void> }

export function InstallAppButton() {
  const installPrompt = React.useRef<InstallPromptEvent | null>(null)
  const [installed, setInstalled] = React.useState(true)

  React.useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    setInstalled(standalone)
    if ("serviceWorker" in navigator && window.isSecureContext) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {})
    }
    const onPrompt = (event: Event) => {
      event.preventDefault()
      installPrompt.current = event as InstallPromptEvent
    }
    const onInstalled = () => {
      installPrompt.current = null
      setInstalled(true)
    }
    window.addEventListener("beforeinstallprompt", onPrompt)
    window.addEventListener("appinstalled", onInstalled)
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt)
      window.removeEventListener("appinstalled", onInstalled)
    }
  }, [])

  if (installed) return null

  async function install() {
    if (installPrompt.current) {
      const pending = installPrompt.current
      installPrompt.current = null
      await pending.prompt()
      return
    }
    const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    window.alert(apple
      ? "В Safari нажмите «Поделиться» → «На экран Домой» → «Добавить»."
      : "Откройте меню браузера и выберите «Установить приложение» или «Добавить на главный экран».")
  }

  return <button type="button" onClick={() => void install()} className="home-install projects-icon-button" aria-label="Установить на главный экран" title="Установить на главный экран"><Download size={18} aria-hidden="true" /></button>
}
