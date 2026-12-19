"use client"

import * as React from "react"
import Link from "next/link"
import { afterLoginPath } from "@/lib/auth-destination"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card"
import {
  loadAuthState,
  signInStudentWithSupabase,
} from "@/lib/auth"
import { QrLoginScanner } from "@/components/auth/qr-login-scanner"
import type { QrCredentials } from "@/lib/qr-login"

export default function LoginPage() {
  const [busy, setBusy] = React.useState(false)
  const [login, setLogin] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [status, setStatus] = React.useState<{
    message: string
    isError: boolean
  } | null>(null)

  React.useEffect(() => {
    const loaded = loadAuthState(window.localStorage)
    if (loaded.user?.login) {
      setLogin(loaded.user.login)
    }
  }, [])

  function handleLoginChange(e: React.ChangeEvent<HTMLInputElement>) {
    setLogin(e.target.value)
  }

  const [scanning, setScanning] = React.useState(false)

  async function handleQrResult(credentials: QrCredentials) {
    setScanning(false)
    setLogin(credentials.login)
    await signIn(credentials.login, credentials.password)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    await signIn(login, password)
  }

  async function signIn(loginValue: string, passwordValue: string) {
    if (busy) return
    setBusy(true)
    setStatus(null)
    try {
      const next = await signInStudentWithSupabase(window.localStorage, {
        login: loginValue,
        password: passwordValue,
      })
      setStatus({
        message: `Добро пожаловать, ${next.user?.nickname}! Переходим к проектам...`,
        isError: false,
      })
      const destination = new URLSearchParams(window.location.search).get("next")
      window.location.replace(sessionStorage.getItem("tlc.pending-student") ? "/settings" : afterLoginPath(destination))
    } catch (err) {
      setBusy(false)
      setStatus({
        message: err instanceof Error ? err.message : "Не удалось выполнить вход.",
        isError: true,
      })
    }
  }

  return (
    <div className="login-page min-h-dvh flex flex-col paper-grid">
      <header className="min-h-[74px] px-5 md:px-16 py-3.5 flex items-center justify-between gap-4 bg-[#f8eedb] border-b-2 border-[#1d1b1a]">
        <Link
          href="/projects"
          className="text-[19px] font-bold tracking-wide text-[#1c1a19] inline-flex items-center gap-2.5"
        >
          Brick Studio
        </Link>
        <Link
          href="/projects"
          prefetch={false}
          className="text-sm font-bold text-[#211f1e] px-4 py-2.5 rounded-md bg-white/85 hover:bg-white shadow-sm transition-transform hover:-translate-y-0.5"
        >
          ← К проектам
        </Link>
      </header>

      <main className="flex-1 grid place-items-center px-4 py-10">
        <Card className="w-full max-w-[460px]">
          <CardHeader className="items-center text-center pb-2">
            <p className="text-[11px] font-bold tracking-[0.16em] uppercase text-[#5b564e]">
              АВТОРИЗАЦИЯ УЧЕНИКА
            </p>
            <h1 className="font-display text-[28px] md:text-[32px] font-bold leading-tight text-[var(--bs-text)]">
              Вход в Brick Studio
            </h1>
            <CardDescription className="max-w-sm">
              Войдите в свой профиль, чтобы синхронизировать проекты роботов
              SPIKE Prime и LEGO EV3.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form id="loginForm" onSubmit={handleSubmit} className="grid gap-4" noValidate>
              <div className="grid gap-2">
                <Label htmlFor="loginInput">Логин</Label>
                <Input
                  id="loginInput"
                  name="login"
                  type="text"
                  maxLength={64}
                  required
                  autoComplete="username"
                  placeholder="Например, Alua_Serik"
                  value={login}
                  onChange={handleLoginChange}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="passwordInput">Пароль</Label>
                <Input
                  id="passwordInput"
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Введите пароль"
                  maxLength={72}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              {status && (
                <p
                  role="status"
                  className={`rounded-md px-3.5 py-2.5 text-[13px] font-bold ${
                    status.isError
                      ? "bg-[#fff1ee] text-[#a9352e]"
                      : "bg-[#f7f0e5] text-[#4a2e10]"
                  }`}
                >
                  {status.message}
                </p>
              )}

              <div className="grid gap-2.5 mt-1.5">
                <Button id="studentLoginBtn" type="submit" disabled={busy} className="w-full">
                  Войти в аккаунт <span aria-hidden="true">→</span>
                </Button>
                <Button id="qrLoginBtn" type="button" variant="outline" disabled={busy} className="w-full" onClick={() => setScanning(true)}>
                  Войти по QR-коду
                </Button>

              </div>
            </form>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3.5 p-4 rounded-md bg-gradient-to-br from-[#f9f4ec] to-[#faf6ee] border border-[#1d1b1a73]">
              <div className="text-center sm:text-left">
                <strong className="block text-sm font-bold text-[#22201f]">
                  Ещё нет аккаунта?
                </strong>
              </div>
              <Link
                id="registerRedirect"
                href="/register"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-md bg-[#f8eedb] border-b-2 border-[#1d1b1a] text-[#1d1b1a] text-sm font-bold shadow-[0_3px_0_rgba(29,27,26,0.16)] hover:bg-[#a8211a] transition-transform hover:-translate-y-0.5 whitespace-nowrap"
              >
                Регистрация <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </CardContent>
        </Card>
      </main>
      {scanning && <QrLoginScanner onResult={handleQrResult} onClose={() => setScanning(false)} />}
    </div>
  )
}
