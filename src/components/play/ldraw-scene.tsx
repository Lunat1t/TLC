"use client"

import { useEffect, useRef, useState } from "react"
import { Pause, Play } from "lucide-react"
import { GEAR_TEETH, WHEEL_SIZES } from "@/lib/knowledge-visual"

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
  pivot: import("three").Group
  camera: import("three").PerspectiveCamera
}

/**
 * Трёхмерная сцена с деталями из LDraw: камера, свет, вращение мышью или пальцем.
 * `setup` расставляет детали, `tick` крутит их каждый кадр. Три.js грузится, только когда сцена нужна.
 */
function useLdrawScene(
  setup: (api: SceneApi) => (() => void) | void,
  tick: (api: SceneApi, seconds: number) => void,
  deps: unknown[],
  playing: boolean
) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")
  const apiRef = useRef<SceneApi | null>(null)
  const tickRef = useRef(tick)
  tickRef.current = tick
  const playingRef = useRef(playing)
  playingRef.current = playing
  const setupRef = useRef(setup)
  setupRef.current = setup
  const cleanupRef = useRef<(() => void) | void>(undefined)
  const rotation = useRef({ x: -0.45, y: 0.5 })
  const ready = useRef(false)

  // Один раз: загрузка библиотеки и деталей, сцена, камера, свет, цикл кадров.
  useEffect(() => {
    let alive = true
    let frame = 0
    let renderer: import("three").WebGLRenderer | null = null
    let removeListeners: (() => void) | null = null
    void (async () => {
      try {
        const [three, parts] = await Promise.all([import("three"), loadParts()])
        const canvas = canvasRef.current
        if (!alive || !canvas) return
        renderer = new three.WebGLRenderer({ canvas, antialias: true })
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
        renderer.setClearColor(0xf7f8f2)
        const scene = new three.Scene()
        scene.add(new three.AmbientLight(0xffffff, 0.85))
        const light = new three.DirectionalLight(0xffffff, 1.1)
        light.position.set(-60, 90, 140)
        scene.add(light)
        const camera = new three.PerspectiveCamera(32, 2, 1, 2000)
        const pivot = new three.Group()
        scene.add(pivot)
        apiRef.current = { three, parts, scene, pivot, camera }

        let dragging = false
        let lx = 0
        let ly = 0
        const down = (e: PointerEvent) => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId) }
        const move = (e: PointerEvent) => {
          if (!dragging) return
          rotation.current.y += (e.clientX - lx) * 0.01
          rotation.current.x = Math.max(-1.3, Math.min(1.3, rotation.current.x + (e.clientY - ly) * 0.01))
          lx = e.clientX
          ly = e.clientY
        }
        const up = () => { dragging = false }
        canvas.addEventListener("pointerdown", down)
        canvas.addEventListener("pointermove", move)
        canvas.addEventListener("pointerup", up)
        removeListeners = () => {
          canvas.removeEventListener("pointerdown", down)
          canvas.removeEventListener("pointermove", move)
          canvas.removeEventListener("pointerup", up)
        }

        const resize = () => {
          const width = canvas.clientWidth || 640
          const height = Math.round(width / 2)
          renderer!.setSize(width, height, false)
          camera.aspect = width / height
          camera.updateProjectionMatrix()
        }
        resize()
        window.addEventListener("resize", resize)
        const prevRemove = removeListeners
        removeListeners = () => {
          prevRemove()
          window.removeEventListener("resize", resize)
        }

        cleanupRef.current = setupRef.current(apiRef.current)
        ready.current = true
        setState("ready")
        let seconds = 0
        let last = performance.now()
        const loop = (now: number) => {
          if (!alive) return
          const dt = Math.min(0.05, (now - last) / 1000)
          last = now
          if (playingRef.current) seconds += dt
          pivot.rotation.x = rotation.current.x
          pivot.rotation.y = rotation.current.y
          tickRef.current(apiRef.current!, seconds)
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
      removeListeners?.()
      cleanupRef.current?.()
      renderer?.dispose()
      ready.current = false
    }
  }, [])

  // При смене выбора (другая шестерня, другое колесо) сцена собирается заново.
  useEffect(() => {
    if (!ready.current || !apiRef.current) return
    cleanupRef.current?.()
    cleanupRef.current = setupRef.current(apiRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { canvasRef, state }
}

function addPart(api: SceneApi, part: string, color: number): import("three").Mesh {
  const { three, parts, pivot } = api
  const geometry = new three.BufferGeometry()
  geometry.setAttribute("position", new three.BufferAttribute(parts[part].positions, 3))
  geometry.computeVertexNormals()
  const material = new three.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.08, side: three.DoubleSide, flatShading: true })
  const mesh = new three.Mesh(geometry, material)
  pivot.add(mesh)
  return mesh
}

function clearPivot(api: SceneApi) {
  for (const child of [...api.pivot.children]) {
    api.pivot.remove(child)
    const mesh = child as import("three").Mesh
    mesh.geometry?.dispose()
    ;(mesh.material as import("three").Material | undefined)?.dispose()
    if (child.children.length) {
      for (const sub of child.children) {
        const m = sub as import("three").Mesh
        m.geometry?.dispose()
        ;(m.material as import("three").Material | undefined)?.dispose()
      }
    }
  }
}

const GEAR_PITCH = 1.25 // радиус делительной окружности шестерни на зуб, единицы LDraw

/** Пара шестерёнок: выбираешь число зубьев, смотришь, как быстро они крутятся. */
export function GearsScene({ a, b }: { a: number; b: number }) {
  const [teethA, setTeethA] = useState<number>(a)
  const [teethB, setTeethB] = useState<number>(b)
  const [playing, setPlaying] = useState(() => !reducedMotion())
  const meshes = useRef<{ a: import("three").Mesh; b: import("three").Mesh } | null>(null)
  const partOf = (teeth: number) => (teeth === 8 ? "3647" : teeth === 16 ? "4019" : teeth === 24 ? "3648b" : "3649")

  const { canvasRef, state } = useLdrawScene(
    (api) => {
      const pa = teethA * GEAR_PITCH
      const pb = teethB * GEAR_PITCH
      const mid = (pb - pa) / 2
      const ma = addPart(api, partOf(teethA), 0xffb840)
      const mb = addPart(api, partOf(teethB), 0xe9ecdc)
      ma.position.x = -pa - mid
      mb.position.x = pb - mid
      meshes.current = { a: ma, b: mb }
      api.camera.position.set(0, 0, Math.max(110, (pa + pb) * 1.9 + 60))
      api.camera.lookAt(0, 0, 0)
      return () => {
        clearPivot(api)
        meshes.current = null
      }
    },
    (_api, seconds) => {
      const m = meshes.current
      if (!m) return
      m.a.rotation.z = -seconds
      m.b.rotation.z = (seconds * teethA) / teethB + Math.PI / teethB
    },
    [teethA, teethB],
    playing
  )

  const ratio = teethA / teethB
  return (
    <figure className="kv">
      <canvas ref={canvasRef} className="kv-canvas" role="img" aria-label="Две шестерёнки из LEGO, их можно вертеть" />
      {state === "loading" && <p className="kv-state">Достаём шестерёнки…</p>}
      {state === "failed" && <p className="kv-state">Картинка не загрузилась, ответь по тексту.</p>}
      <div className="kv-row"><span>Ведущая</span>{GEAR_TEETH.map((t) => <button key={t} type="button" className="kv-chip" aria-pressed={teethA === t} onClick={() => setTeethA(t)}>{t}</button>)}</div>
      <div className="kv-row"><span>Ведомая</span>{GEAR_TEETH.map((t) => <button key={t} type="button" className="kv-chip" aria-pressed={teethB === t} onClick={() => setTeethB(t)}>{t}</button>)}</div>
      <p className="kv-read">
        <b>{ratio === 1 ? "Скорость та же" : ratio < 1 ? `Ведомая медленнее в ${teethB / teethA} раз` : `Ведомая быстрее в ${teethA / teethB} раз`}</b>
        <b>{ratio === 1 ? "Сила та же" : ratio < 1 ? `Сила больше в ${teethB / teethA} раз` : `Сила меньше в ${teethA / teethB} раз`}</b>
        <button type="button" className="kv-play" aria-pressed={!playing} onClick={() => setPlaying((v) => !v)}>
          {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />} {playing ? "Стоп" : "Крутить"}
        </button>
      </p>
    </figure>
  )
}

/** Колесо из LDraw: выбираешь размер и число оборотов, внизу сколько оно проехало. */
export function WheelScene({ size }: { size: number }) {
  const [index, setIndex] = useState(Math.min(WHEEL_SIZES.length - 1, Math.max(0, size)))
  const [turns, setTurns] = useState(1)
  const group = useRef<import("three").Group | null>(null)
  const turnsRef = useRef(turns)
  turnsRef.current = turns
  const wheel = WHEEL_SIZES[index]

  const { canvasRef, state } = useLdrawScene(
    (api) => {
      const holder = new api.three.Group()
      const rim = addPart(api, wheel.rim, 0xcfd4c2)
      const tyre = addPart(api, wheel.tyre, 0x2b2b2b)
      api.pivot.remove(rim, tyre)
      holder.add(rim, tyre)
      api.pivot.add(holder)
      group.current = holder
      api.camera.position.set(0, 0, Math.max(90, api.parts[wheel.tyre].radius * 4.3))
      api.camera.lookAt(0, 0, 0)
      return () => {
        clearPivot(api)
        group.current = null
      }
    },
    () => {
      if (group.current) group.current.rotation.z = -turnsRef.current * 2 * Math.PI
    },
    [index],
    true
  )

  const around = (Math.PI * wheel.diameter) / 10
  return (
    <figure className="kv">
      <canvas ref={canvasRef} className="kv-canvas" role="img" aria-label="Колесо из LEGO, его можно вертеть" />
      {state === "loading" && <p className="kv-state">Достаём колесо…</p>}
      {state === "failed" && <p className="kv-state">Картинка не загрузилась, ответь по тексту.</p>}
      <div className="kv-row"><span>Колесо</span>{WHEEL_SIZES.map((w, i) => <button key={w.name} type="button" className="kv-chip" aria-pressed={index === i} onClick={() => setIndex(i)}>{w.name}</button>)}</div>
      <div className="kv-row">
        <label htmlFor="kv-turns">Оборотов</label>
        <input id="kv-turns" type="range" min={0} max={5} step={0.25} value={turns} onChange={(e) => setTurns(Number(e.target.value))} />
        <b>{turns}</b>
      </div>
      <p className="kv-read"><b>За один оборот около {around.toFixed(1)} см</b><b>За {turns} об. проедет около {(around * turns).toFixed(1)} см</b></p>
    </figure>
  )
}
