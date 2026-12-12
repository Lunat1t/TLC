"use client"

import { useEffect, useState } from "react"
import QRCode from "qrcode"
import { Printer } from "lucide-react"
import "./student-qr.css"

export interface QrStudent {
  studentId: string
  nickname: string
}

interface QrCard {
  studentId: string
  nickname: string
  login: string
  image: string
}

/**
 * Выдача карточек для QR-входа. Сначала предупреждение: у каждого выбранного ученика появится новый
 * пароль, а старый перестанет работать. После подтверждения сервер выдаёт коды, листом можно печатать.
 */
export function StudentQrDialog({ students, onClose }: { students: QrStudent[]; onClose: () => void }) {
  const [step, setStep] = useState<"confirm" | "busy" | "ready">("confirm")
  const [cards, setCards] = useState<QrCard[]>([])
  const [error, setError] = useState("")

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])

  async function issue() {
    setStep("busy")
    setError("")
    try {
      const response = await fetch("/api/school/student-qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentIds: students.map((student) => student.studentId) }),
      })
      const json = (await response.json().catch(() => ({}))) as {
        cards?: { studentId: string; nickname: string; login: string; payload: string }[]
        error?: { message?: string }
      }
      if (!response.ok || !json.cards) throw new Error(json.error?.message || "Не удалось выдать коды.")
      const made = await Promise.all(
        json.cards.map(async (card) => ({
          studentId: card.studentId,
          nickname: card.nickname,
          login: card.login,
          image: await QRCode.toDataURL(card.payload, { errorCorrectionLevel: "M", margin: 2, width: 320 }),
        }))
      )
      made.sort((a, b) => a.nickname.localeCompare(b.nickname, "ru"))
      setCards(made)
      setStep("ready")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось выдать коды.")
      setStep("confirm")
    }
  }

  return (
    <div className="sqr-backdrop" role="dialog" aria-modal="true" aria-label="QR-вход для учеников">
      <div className="sqr-box">
        {step !== "ready" ? (
          <>
            <h2>QR-вход для {students.length === 1 ? students[0].nickname : `учеников: ${students.length}`}</h2>
            <p>
              Каждому ученику будет выдан новый пароль, он зашит в QR-код. Прежний пароль перестанет работать.
              Карточку можно распечатать, ученик показывает её фронтальной камере на странице входа.
            </p>
            {error && <p className="sqr-error" role="alert">{error}</p>}
            <div className="sqr-actions">
              <button type="button" className="sqr-primary" disabled={step === "busy"} onClick={() => void issue()}>
                {step === "busy" ? "Выдаём…" : "Выдать коды"}
              </button>
              <button type="button" className="sqr-secondary" onClick={onClose}>Отмена</button>
            </div>
          </>
        ) : (
          <>
            <div className="sqr-head no-print">
              <h2>Карточки для входа</h2>
              <div className="sqr-actions">
                <button type="button" className="sqr-primary" onClick={() => window.print()}>
                  <Printer size={18} aria-hidden="true" /> Печать
                </button>
                <button type="button" className="sqr-secondary" onClick={onClose}>Закрыть</button>
              </div>
            </div>
            <p className="no-print sqr-note">Коды показаны один раз. Если карточка потеряется, выдайте новую: старая перестанет работать.</p>
            <div className="sqr-sheet">
              {cards.map((card) => (
                <figure key={card.studentId} className="sqr-card">
                  <img src={card.image} alt={`QR-код для входа: ${card.nickname}`} />
                  <figcaption>
                    <strong>{card.nickname}</strong>
                    <span>Логин: {card.login}</span>
                    <small>Brick Studio: «Войти по QR-коду»</small>
                  </figcaption>
                </figure>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
