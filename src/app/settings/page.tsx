"use client"

import Link from "next/link"
import { useEffect, useState, type FormEvent } from "react"
import { ArrowLeft, UserRound, Volume2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useAccess } from "@/components/auth/access-provider"
import { signOutFromSupabase } from "@/lib/auth"
import { NICKNAME_MAX_LENGTH, validateNickname } from "@/lib/account-credentials"
import { useAccountProjects } from "@/components/lab/account-projects"
import { useAccountWorkspace } from "@/components/lab/account-workspace"
import { createClient } from "@/utils/supabase/client"
import { JoinSchoolForm } from "@/components/billing/join-school-form"
import { BILLING_PLANS } from "@/lib/billing/plans"
import { ANDROID_APK_URL } from "@/lib/android-app"
import { isNativeApp } from "@/lib/native-bluetooth"
import { playUiSound, setSoundsEnabled, soundsEnabled } from "@/lib/ui-sound"

function downloadBackupFile(raw: string | null, filename: string) {
  if (raw === null) return
  const url = URL.createObjectURL(new Blob([raw], { type: "application/json" }))
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function SettingsPage() {
  const workspace = useAccountWorkspace()
  const library = useAccountProjects()
  const access = useAccess()
  const router = useRouter()

  const [tab, setTab] = useState<"account" | "sound">("account")
  // Выключатель звука хранится на устройстве; читаем после монтирования, чтобы не расходиться с сервером.
  const [sounds, setSounds] = useState(true)
  useEffect(() => setSounds(soundsEnabled()), [])
  // Внутри самого приложения кнопка не нужна; пока не знаем, где мы, её не показываем.
  const [offerApk, setOfferApk] = useState(false)
  useEffect(() => setOfferApk(!isNativeApp()), [])

  const [nicknameDraft, setNicknameDraft] = useState("")
  const [nicknameBusy, setNicknameBusy] = useState(false)
  const [nicknameError, setNicknameError] = useState("")
  const [nicknameSuccess, setNicknameSuccess] = useState("")
  const [signOutBusy, setSignOutBusy] = useState(false)

  const currentNickname = access.profile?.nickname ?? ""
  useEffect(() => {
    setNicknameDraft(currentNickname)
  }, [currentNickname])

  const categories = [
    { id: "account" as const, label: "Аккаунт", icon: UserRound },
    { id: "sound" as const, label: "Звук", icon: Volume2 },
  ]

  const trimmedDraft = nicknameDraft.trim()
  const nicknameUnchanged = trimmedDraft === currentNickname.trim()
  const canSubmitNickname =
    Boolean(access.userId) &&
    access.ready &&
    Boolean(access.profile) &&
    !nicknameBusy &&
    trimmedDraft.length > 0 &&
    !nicknameUnchanged

  const showDashboardLink = access.role !== "parent"

  async function handleNicknameSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!access.userId || !access.ready || !access.profile || nicknameBusy) return

    setNicknameError("")
    setNicknameSuccess("")

    let nextNickname: string
    try {
      nextNickname = validateNickname(nicknameDraft)
    } catch (err) {
      setNicknameError(err instanceof Error ? err.message : "Проверьте имя.")
      return
    }

    if (nextNickname === currentNickname.trim()) return

    setNicknameBusy(true)
    try {
      const { data, error: saveError } = await createClient()
        .from("profiles")
        .update({ nickname: nextNickname })
        .eq("id", access.userId)
        .select("nickname")
        .single()

      if (saveError || !data?.nickname) {
        setNicknameError("Не удалось сохранить имя. Попробуйте ещё раз.")
        return
      }

      access.updateProfile({ nickname: data.nickname })
      setNicknameDraft(data.nickname)
      setNicknameSuccess("Имя сохранено.")
    } catch {
      setNicknameError("Не удалось сохранить имя. Проверьте подключение и попробуйте ещё раз.")
    } finally {
      setNicknameBusy(false)
    }
  }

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

  return (
    <main className="workspace-settings">
      <aside className="settings-sidebar">
        {showDashboardLink && (
          <Link href="/dashboard" className="settings-home">
            <ArrowLeft size={18} aria-hidden="true" />
            <span>На главную</span>
          </Link>
        )}
        <h1>Настройки</h1>
        <nav aria-label="Категории настроек">
          {categories.map((category) => (
            <button
              type="button"
              key={category.id}
              aria-current={tab === category.id ? "page" : undefined}
              onClick={() => setTab(category.id)}
            >
              <category.icon size={20} aria-hidden="true" />
              <span>{category.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <div className="settings-detail">
        <h2 className="settings-title">
          {categories.find((category) => category.id === tab)?.label}
        </h2>

        <section hidden={tab !== "sound"}>
          <label>
            <span>Звуки кнопок</span>
            <input
              type="checkbox"
              role="switch"
              className="settings-switch"
              checked={sounds}
              onChange={(e) => {
                setSoundsEnabled(e.target.checked)
                setSounds(e.target.checked)
                if (e.target.checked) playUiSound("tap")
              }}
            />
          </label>
        </section>

        <section hidden={tab !== "account"} className="settings-account-section">
          {access.userId ? (
            <div className="settings-account-panel">
              <form className="settings-nickname-form" onSubmit={handleNicknameSubmit} noValidate>
                <label htmlFor="settings-nickname-input" className="settings-field-label">
                  Имя
                </label>
                <div className="settings-nickname-row">
                  <input
                    id="settings-nickname-input"
                    type="text"
                    className="settings-input"
                    maxLength={NICKNAME_MAX_LENGTH}
                    autoComplete="name"
                    placeholder="Введите имя"
                    disabled={!access.ready || !access.profile || nicknameBusy}
                    value={nicknameDraft}
                    onChange={(e) => {
                      setNicknameDraft(e.target.value)
                      if (nicknameError) setNicknameError("")
                      if (nicknameSuccess) setNicknameSuccess("")
                    }}
                    aria-invalid={Boolean(nicknameError)}
                  />
                  <button
                    type="submit"
                    className="settings-primary-btn"
                    disabled={!canSubmitNickname}
                  >
                    {nicknameBusy ? "Сохраняем…" : "Сохранить"}
                  </button>
                </div>
                {nicknameError && (
                  <p role="alert" className="settings-feedback is-error">
                    {nicknameError}
                  </p>
                )}
                {nicknameSuccess && (
                  <p role="status" className="settings-feedback is-success">
                    {nicknameSuccess}
                  </p>
                )}
                {!nicknameError && access.error && (
                  <p role="alert" className="settings-feedback is-error">
                    {access.error.message}
                  </p>
                )}
              </form>

              <div className="settings-subscription-card" style={{ display: "grid", gap: 12, paddingTop: 14, borderTop: "1px solid rgba(162,155,146,0.22)" }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <div>
                    <strong style={{ display: "block", fontSize: 15 }}>Подписка и школа</strong>
                    <span style={{ fontSize: 13, opacity: 0.8 }}>
                      {access.entitlements.isAdmin
                        ? "Режим администратора"
                        : access.canAccessLearning
                          ? `Тариф: ${BILLING_PLANS.find((p) => p.id === access.entitlements.plan)?.name ?? access.entitlements.plan ?? "Активен"}${access.entitlements.orgName ? ` · ${access.entitlements.orgName}` : ""}`
                          : "Подписка не активна"}
                    </span>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <Link href="/billing" className="settings-secondary-btn" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", padding: "0 14px" }}>
                      Тарифы
                    </Link>
                    {access.canManageSchool && (
                      <Link href="/teacher/school" className="settings-secondary-btn" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", padding: "0 14px" }}>
                        Школа и коды
                      </Link>
                    )}
                  </div>
                </div>
                {access.role !== "parent" && <JoinSchoolForm compact={true} />}
              </div>

              <div className="settings-subscription-card" style={{ display: "grid", gap: 12, paddingTop: 14, borderTop: "1px solid rgba(162,155,146,0.22)" }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <div>
                    <strong style={{ display: "block", fontSize: 15 }}>Резервная копия программ</strong>
                    <span style={{ fontSize: 13, opacity: 0.8 }}>
                      Скачать программы в файл JSON
                    </span>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <button
                      type="button"
                      className="settings-secondary-btn"
                      disabled={!library.ready && library.backupRaw() === null}
                      onClick={() => downloadBackupFile(library.backupRaw() ?? "[]", "tlc-projects-backup.json")}
                    >
                      Скачать резервную копию (JSON)
                    </button>
                    {library.hasLocalBackup && (
                      <button
                        type="button"
                        className="settings-secondary-btn"
                        onClick={() => downloadBackupFile(library.downloadLocalRaw(), "tlc-browser-programs-backup.json")}
                      >
                        Программы этого браузера
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="settings-account-actions">
                <button
                  type="button"
                  className="settings-signout"
                  disabled={signOutBusy}
                  onClick={() => void handleSignOut()}
                >
                  {signOutBusy ? "Сохраняем и выходим…" : "Выйти из аккаунта"}
                </button>
              </div>
            </div>
          ) : (
            <div className="settings-account-anon">
              <Link href="/login" className="settings-primary-btn settings-login-link">
                Войти
              </Link>
              <Link href="/register" className="settings-secondary-btn settings-register-link">
                Регистрация
              </Link>
              {library.hasLocalBackup && (
                <button
                  type="button"
                  className="settings-secondary-btn"
                  onClick={() => downloadBackupFile(library.downloadLocalRaw(), "tlc-browser-programs-backup.json")}
                >
                  Скачать программы браузера (JSON)
                </button>
              )}
            </div>
          )}
        </section>

        {offerApk && tab === "account" && (
          <section hidden={tab !== "account"} className="settings-subscription-card" style={{ display: "grid", gap: 8, paddingTop: 14, marginTop: 14, borderTop: "1px solid rgba(162,155,146,0.22)" }}>
            <strong style={{ display: "block", fontSize: 15 }}>Приложение для Android</strong>
            <span style={{ fontSize: 13, opacity: 0.8 }}>
              Скачайте файл и откройте его на планшете или телефоне. Если Android спросит, разрешите установку из этого источника.
            </span>
            <a
              href={ANDROID_APK_URL}
              download="brick-studio.apk"
              className="settings-secondary-btn"
              style={{ minHeight: 44, display: "inline-flex", alignItems: "center", justifySelf: "start", padding: "0 14px" }}
            >
              Скачать APK
            </a>
          </section>
        )}
      </div>
    </main>
  )
}
