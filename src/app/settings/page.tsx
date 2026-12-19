"use client"

import Link from "next/link"
import { useEffect, useState, type FormEvent } from "react"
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
import { purgeProjectCache } from "@/lib/project-sync"
import { createBrowserProjectJournal } from "@/lib/project-journal"
import "./settings.css"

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

  const trimmedDraft = nicknameDraft.trim()
  const nicknameUnchanged = trimmedDraft === currentNickname.trim()
  const canSubmitNickname =
    Boolean(access.userId) &&
    access.ready &&
    Boolean(access.profile) &&
    !nicknameBusy &&
    trimmedDraft.length > 0 &&
    !nicknameUnchanged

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
      if (workspace.userId) await purgeProjectCache(workspace.userId, createBrowserProjectJournal()).catch(() => {})
      await signOutFromSupabase(localStorage)
      router.replace("/login")
      router.refresh()
    } finally {
      setSignOutBusy(false)
    }
  }

  const backupButtons = (
    <>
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
    </>
  )

  return (
    <main className="workspace-settings">
      <h1 className="settings-heading">Настройки</h1>

      <div className="settings-grid">
        {access.userId ? (
          <>
            <section className="settings-card" aria-labelledby="settings-profile-title">
              <h2 id="settings-profile-title">Профиль</h2>
              <form className="settings-nickname-form" onSubmit={handleNicknameSubmit} noValidate>
                <label htmlFor="settings-nickname-input" className="settings-field-label">
                  Имя
                </label>
                <div className="settings-nickname-row">
                  <input
                    id="settings-nickname-input"
                    className="settings-input"
                    type="text"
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
                  <button type="submit" className="settings-primary-btn" disabled={!canSubmitNickname}>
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
              <button
                type="button"
                className="settings-signout"
                disabled={signOutBusy}
                onClick={() => void handleSignOut()}
              >
                {signOutBusy ? "Сохраняем и выходим…" : "Выйти из аккаунта"}
              </button>
            </section>

            <section className="settings-card" aria-labelledby="settings-plan-title">
              <h2 id="settings-plan-title">Подписка и школа</h2>
              <div className="settings-plan-row">
                <p className="settings-note">
                  {access.entitlements.isAdmin
                    ? "Режим администратора"
                    : access.canAccessLearning
                      ? `Тариф: ${BILLING_PLANS.find((p) => p.id === access.entitlements.plan)?.name ?? access.entitlements.plan ?? "Активен"}${access.entitlements.orgName ? ` · ${access.entitlements.orgName}` : ""}`
                      : "Подписка не активна"}
                </p>
                <div className="settings-row">
                  <Link href="/billing" className="settings-secondary-btn">
                    Тарифы
                  </Link>
                  {access.canManageSchool && (
                    <Link href="/teacher/school" className="settings-secondary-btn">
                      Школа и коды
                    </Link>
                  )}
                </div>
              </div>
              {access.role !== "parent" && <JoinSchoolForm compact={true} />}
            </section>
          </>
        ) : (
          <section className="settings-card" aria-labelledby="settings-guest-title">
            <h2 id="settings-guest-title">Аккаунт</h2>
            <div className="settings-row">
              <Link href="/login" className="settings-primary-btn">
                Войти
              </Link>
              <Link href="/register" className="settings-secondary-btn">
                Регистрация
              </Link>
            </div>
          </section>
        )}

        <section className="settings-card" aria-labelledby="settings-device-title">
          <h2 id="settings-device-title">Это устройство</h2>
          <label className="settings-switch-row">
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
          <div className="settings-row">
            {access.userId ? backupButtons : library.hasLocalBackup && (
              <button
                type="button"
                className="settings-secondary-btn"
                onClick={() => downloadBackupFile(library.downloadLocalRaw(), "tlc-browser-programs-backup.json")}
              >
                Скачать программы браузера (JSON)
              </button>
            )}
            {offerApk && (
              <a href={ANDROID_APK_URL} download="brick-studio.apk" className="settings-secondary-btn">
                Приложение для Android
              </a>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
