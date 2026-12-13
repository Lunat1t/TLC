"use client"

import { useEffect, useRef, useState } from "react"
import { WHEEL_SIZES } from "@/lib/knowledge-visual"

type Three = typeof import("three")

interface PartMesh {
  /** Положения вершин: треугольники подряд, ось детали вдоль Z, центр в нуле. */
  positions: Float32Array
  radius: number
}

let partsPromise: Promise<Record<string, PartMesh>> | null = null

/** Модели деталей LDraw одним файлом: читаются один раз и хранятся в памяти страницы. */
function loadParts(): Promise<Record<string, PartMesh>> {
  if (!partsPromise) {
    partsPromise = fetch("/models/ldraw-parts.json")
      .then((response) => {
        if (!response.ok) throw new Error("parts")
        return response.json() as Promise<Record<string, { scale: number; data: string }>>
      })
      .then((raw) => {
        const parts: Record<string, PartMesh> = {}
        for (const [name, entry] of Object.entries(raw)) {
          const binary = atob(entry.data)
          const bytes = new Uint8Array(binary.length)
          for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
          const q = new Int16Array(bytes.buffer)
          const p = new Float32Array(q.length)
          let min = [Infinity, Infinity, Infinity]
          let max = [-Infinity, -Infinity, -Infinity]
          for (let i = 0; i < q.length; i += 3) {
            for (let k = 0; k < 3; k += 1) {
              const v = q[i + k] * entry.scale
              p[i + k] = v
              if (v < min[k]) min[k] = v
              if (v > max[k]) max[k] = v
            }
          }
          // Центр детали в ноль, вверх: в LDraw ось Y смотрит вниз.
          const c = [0, 1, 2].map((k) => (min[k] + max[k]) / 2)
          let radius = 0
          for (let i = 0; i < p.length; i += 3) {
            p[i] -= c[0]
            p[i + 1] = -(p[i + 1] - c[1])
            p[i + 2] -= c[2]
            radius = Math.max(radius, Math.hypot(p[i], p[i + 1]))
          }
          parts[name] = { positions: p, radius }
        }
        return parts
      })
      .catch((error) => {
        partsPromise = null
        throw error
      })
  }
  return partsPromise
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

interface SceneApi {
  three: Three
  parts: Record<string, PartMesh>
  scene: import("three").Scene
  camera: import("three").OrthographicCamera
}

/**
 * Плоская (2D) сцена с деталями LDraw: вид строго спереди, без вращения мышью и без кнопок.
 * `build` расставляет детали и подбирает рамку кадра, `tick` крутит их каждый кадр. Три.js грузится, только когда сцена нужна.
 */
function useLdrawScene(
  build: (api: SceneApi) => { tick: (seconds: number) => void; halfWidth: number },
  animate: boolean
) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")
  const buildRef = useRef(build)
  buildRef.current = build

  useEffect(() => {
    let alive = true
    let frame = 0
    let renderer: import("three").WebGLRenderer | null = null
    let onResize: (() => void) | null = null
    void (async () => {
      try {
        const [three, parts] = await Promise.all([import("three"), loadParts()])
        const canvas = canvasRef.current
        if (!alive || !canvas) return
        renderer = new three.WebGLRenderer({ canvas, antialias: true })
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
        renderer.setClearColor(0xf7f8f2)
        const scene = new three.Scene()
        scene.add(new three.AmbientLight(0xffffff, 0.8))
        const light = new three.DirectionalLight(0xffffff, 1.1)
        light.position.set(-60, 90, 140)
        scene.add(light)
        const camera = new three.OrthographicCamera(-1, 1, 1, -1, 1, 2000)
        camera.position.set(0, 0, 500)
        camera.lookAt(0, 0, 0)
        const built = buildRef.current({ three, parts, scene, camera })

        const resize = () => {
          const width = canvas.clientWidth || 640
          const height = Math.round(width / 2)
          renderer!.setSize(width, height, false)
          camera.left = -built.halfWidth
          camera.right = built.halfWidth
          camera.top = built.halfWidth / 2
          camera.bottom = -built.halfWidth / 2
          camera.updateProjectionMatrix()
        }
        resize()
        onResize = resize
        window.addEventListener("resize", resize)
        setState("ready")

        let seconds = 0
        let last = performance.now()
        const loop = (now: number) => {
          if (!alive) return
          const dt = Math.min(0.05, (now - last) / 1000)
          last = now
          if (animate) seconds += dt
          built.tick(seconds)
          renderer!.render(scene, camera)
          frame = requestAnimationFrame(loop)
        }
        frame = requestAnimationFrame(loop)
      } catch {
        if (alive) setState("failed")
      }
    })()
    return () => {
      alive = false
      cancelAnimationFrame(frame)
      if (onResize) window.removeEventListener("resize", onResize)
      renderer?.dispose()
    }
  }, [animate])

  return { canvasRef, state }
}

function addPart(api: SceneApi, part: string, color: number): import("three").Mesh {
  const { three, parts, scene } = api
  const geometry = new three.BufferGeometry()
  geometry.setAttribute("position", new three.BufferAttribute(parts[part].positions, 3))
  geometry.computeVertexNormals()
  const material = new three.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.08, side: three.DoubleSide, flatShading: true })
  const mesh = new three.Mesh(geometry, material)
  scene.add(mesh)
  return mesh
}

const GEAR_PITCH = 1.25 // радиус делительной окружности шестерни на зуб, единицы LDraw
const gearPart = (teeth: number) => (teeth === 8 ? "3647" : teeth === 16 ? "4019" : teeth === 24 ? "3648b" : "3649")

/** Пара шестерёнок из LDraw, вид спереди: крутятся сами, зубья в зацеплении. */
export function GearsScene({ a, b }: { a: number; b: number }) {
  const animate = useRef(!reducedMotion()).current
  const { canvasRef, state } = useLdrawScene((api) => {
    const pa = a * GEAR_PITCH
    const pb = b * GEAR_PITCH
    const mid = (pb - pa) / 2
    const ma = addPart(api, gearPart(a), 0xffb840)
    const mb = addPart(api, gearPart(b), 0xe9ecdc)
    ma.position.x = -pa - mid
    mb.position.x = pb - mid
    const width = pa + pb + api.parts[gearPart(a)].radius + api.parts[gearPart(b)].radius
    return {
      halfWidth: Math.max(width / 2, api.parts[gearPart(b)].radius * 2) * 1.05,
      tick: (seconds) => {
        ma.rotation.z = -seconds
        mb.rotation.z = (seconds * a) / b + Math.PI / b
      },
    }
  }, animate)
  return (
    <figure className="kv">
      <canvas ref={canvasRef} className="kv-canvas" role="img" aria-label="Две шестерёнки из LEGO крутятся, зубья в зацеплении" />
      {state === "loading" && <p className="kv-state">Достаём шестерёнки…</p>}
      {state === "failed" && <p className="kv-state">Картинка не загрузилась, ответь по тексту.</p>}
    </figure>
  )
}

/** Колесо из LDraw, вид спереди: катится на месте. */
export function WheelScene({ size }: { size: number }) {
  const animate = useRef(!reducedMotion()).current
  const wheel = WHEEL_SIZES[Math.min(WHEEL_SIZES.length - 1, Math.max(0, size))]
  const { canvasRef, state } = useLdrawScene((api) => {
    const rim = addPart(api, wheel.rim, 0xcfd4c2)
    const tyre = addPart(api, wheel.tyre, 0x2b2b2b)
    const radius = api.parts[wheel.tyre].radius
    return {
      halfWidth: radius * 1.9,
      tick: (seconds) => {
        rim.rotation.z = -seconds * 1.2
        tyre.rotation.z = -seconds * 1.2
      },
    }
  }, animate)
  return (
    <figure className="kv">
      <canvas ref={canvasRef} className="kv-canvas" role="img" aria-label="Колесо из LEGO крутится" />
      {state === "loading" && <p className="kv-state">Достаём колесо…</p>}
      {state === "failed" && <p className="kv-state">Картинка не загрузилась, ответь по тексту.</p>}
    </figure>
  )
}
