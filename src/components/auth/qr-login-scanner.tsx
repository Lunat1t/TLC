"use client"

import { useEffect, useRef, useState } from "react"
import jsQR from "jsqr"
import { parseQrPayload, type QrCredentials } from "@/lib/qr-login"
import "./qr-login-scanner.css"

const MAX_SIDE = 720
const FRAME_MS = 120

function cameraErrorText(error: unknown): string {
  const name = error instanceof DOMException ? error.name : ""
  if (name === "NotAllowedError" || name === "SecurityError") return "Разрешите доступ к камере в настройках браузера и откройте окно снова."
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Камера не найдена. Войдите по логину и паролю."
  if (name === "NotReadableError") return "Камеру сейчас использует другая программа. Закройте её и попробуйте ещё раз."
  return "Не удалось включить камеру. Войдите по логину и паролю."
}

/**
 * Окно сканера QR-входа. Включается фронтальная камера: ученик показывает карточку планшету,
 * как при видеозвонке. Картинка в окне зеркальная, чтобы руку было удобно наводить; читалка jsQR
 * понимает и зеркальный кадр, поэтому как камера его отдаёт, неважно.
 */
export function QrLoginScanner({ onResult, onClose }: { onResult: (credentials: QrCredentials) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [message, setMessage] = useState("Включаем камеру. Если браузер спросит, разрешите доступ.")
  const [failed, setFailed] = useState(false)
  const resultRef = useRef(onResult)
  resultRef.current = onResult

  useEffect(() => {
    let stream: MediaStream | null = null
    let timer = 0
    let stopped = false
    let warnedForeign = false
    const canvas = document.createElement("canvas")
    const context = canvas.getContext("2d", { willReadFrequently: true })

    function scan() {
      const video = videoRef.current
      if (stopped || !video || !context) return
      if (video.readyState >= 2 && video.videoWidth > 0) {
        const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight))
        const width = Math.round(video.videoWidth * scale)
        const height = Math.round(video.videoHeight * scale)
        canvas.width = width
        canvas.height = height
        context.drawImage(video, 0, 0, width, height)
        const image = context.getImageData(0, 0, width, height)
        const found = jsQR(image.data, width, height, { inversionAttempts: "attemptBoth" })
        if (found?.data) {
          const credentials = parseQrPayload(found.data)
          if (credentials) {
            stopped = true
            setMessage("Код найден, входим…")
            resultRef.current(credentials)
            return
          }
          if (!warnedForeign) {
            warnedForeign = true
            setMessage("Это не карточка Brick Studio. Покажите карточку от учителя.")
          }
        }
      }
      timer = window.setTimeout(scan, FRAME_MS)
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setFailed(true)
        setMessage("Камера недоступна в этом браузере. Войдите по логину и паролю.")
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        })
        if (stopped) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          await video.play().catch(() => undefined)
        }
        setMessage("Покажите карточку камере")
        scan()
      } catch (error) {
        setFailed(true)
        setMessage(cameraErrorText(error))
      }
    }

    void start()
    return () => {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <div className="qrs-backdrop" role="dialog" aria-modal="true" aria-label="Вход по QR-коду">
      <div className="qrs-box">
        <div className="qrs-view">
          <video ref={videoRef} className="qrs-video" playsInline muted aria-hidden="true" />
          {!failed && <span className="qrs-frame" aria-hidden="true" />}
        </div>
        <p className={`qrs-message${failed ? " is-error" : ""}`} role="status">{message}</p>
        <button type="button" className="qrs-close" onClick={onClose}>Отмена</button>
      </div>
    </div>
  )
}
