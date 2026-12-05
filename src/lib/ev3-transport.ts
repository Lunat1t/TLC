/**
 * Транспорт для LEGO EV3 со стоковой прошивкой по Bluetooth (Web Serial, профиль SPP).
 * На EV3 не работает наша программа, поэтому транспорт сам играет её роль:
 * принимает строки протокола TLC (h, k, x, m, d, a, t, n, u, g) и отвечает теми же
 * строками, что и hub_program.py (SOCER3_READY, SOCER_PORTS, SOCER_DIST, SOCER_SNS, SOCER2_ACK…).
 *
 * Стоковая прошивка не знает о потере связи, поэтому непрерывный ход мотора выдаётся
 * «в аренду» на LEASE_MS и продлевается, пока приходят ответы. Пропал Bluetooth — моторы
 * сами остановятся через LEASE_MS.
 */
import {
  MOTOR_PORTS, SENSOR_PORTS, SPP_UUID, colorName, frame, getTypeMode, isMotor, playTone, portMask,
  readFloat, readSi, runForDegrees, runForTime, sensorTypeFor, speedPercent, splitReplies, stopMotors, stopSound,
  type Reply, type TlcSensorType,
} from './ev3-direct.ts'
import {isNativeApp} from './native-bluetooth.ts'
import {createNativeEv3Port, loadEv3SerialPlugin} from './native-ev3-serial.ts'

export type SerialLike = {
  open(options: {baudRate: number}): Promise<void>
  close(): Promise<void>
  readable: ReadableStream<Uint8Array> | null
  writable: WritableStream<Uint8Array> | null
}
export type Ev3Options = {
  requestPort?: () => Promise<SerialLike>
  now?: () => number
  setInterval?: (fn: () => void, ms: number) => unknown
  clearInterval?: (id: unknown) => void
  replyTimeoutMs?: number
}

const LEASE_MS = 700
const POLL_MS = 150
const ACK_MS = 250
const LINK_TIMEOUT_MS = 2000
const MAX_SPEED = 1000

type Continuous = {percent: number; power: boolean}

export function createEv3BluetoothTransport(options: Ev3Options = {}) {
  const now = options.now ?? (() => Date.now())
  const every = options.setInterval ?? ((fn: () => void, ms: number) => setInterval(fn, ms))
  const cancelEvery = options.clearInterval ?? ((id: unknown) => clearInterval(id as ReturnType<typeof setInterval>))
  const replyTimeoutMs = options.replyTimeoutMs ?? 1500

  let port: SerialLike | null = null
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  let writer: WritableStreamDefaultWriter<Uint8Array> | null = null
  let emit: (line: string) => void = () => {}
  let lost: () => void = () => {}
  let counter = 0
  let pending = new Map<number, {resolve: (r: Reply) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout>}>()
  let timer: unknown = null
  let closed = true

  const motors = new Set<string>()
  const sensors = new Map<string, {device: number; type: TlcSensorType}>()
  const continuous = new Map<string, Continuous>()
  let linkActive = false
  let lastCommand = 0
  let lastAck = 0
  let lastPoll = 0
  let polling = false
  let colorPhase = 0
  let gyroOffset = 0
  const telemetry = new Map<string, string>()

  async function send(bytes: Uint8Array) {
    if (!writer) throw new Error('EV3 не подключён')
    await writer.write(bytes)
  }

  function nextCounter() { counter = (counter + 1) & 0xffff; return counter }

  /** Команда без ответа: моторы, звук. */
  function fire(ops: number[]) { return send(frame(nextCounter(), ops, 0, false)) }

  /** Команда с ответом: опрос датчиков, проверка связи. */
  function ask(ops: number[], globals: number): Promise<Reply> {
    const id = nextCounter()
    return new Promise<Reply>((resolve, reject) => {
      const timeout = setTimeout(() => { pending.delete(id); reject(new Error('EV3 не ответил')) }, replyTimeoutMs)
      pending.set(id, {resolve, reject, timer: timeout})
      send(frame(id, ops, globals, true)).catch(error => { clearTimeout(timeout); pending.delete(id); reject(error) })
    })
  }

  async function readLoop() {
    let buffer: Uint8Array = new Uint8Array(0)
    try {
      while (reader) {
        const {value, done} = await reader.read()
        if (done || !value) break
        const merged = new Uint8Array(buffer.length + value.length)
        merged.set(buffer); merged.set(value, buffer.length)
        const {replies, rest} = splitReplies(merged)
        buffer = rest
        for (const reply of replies) {
          const waiting = pending.get(reply.counter)
          if (!waiting) continue
          pending.delete(reply.counter); clearTimeout(waiting.timer)
          if (reply.ok) waiting.resolve(reply)
          else waiting.reject(new Error('EV3 отклонил команду'))
        }
      }
    } catch { /* поток закрыт */ }
    if (!closed) lost()
  }

  async function scanPorts() {
    // 4 датчика + 4 мотора, по 2 байта (тип, режим) на порт.
    const ops: number[] = []
    SENSOR_PORTS.forEach((_, i) => ops.push(...getTypeMode(i, i * 2)))
    MOTOR_PORTS.forEach((_, i) => ops.push(...getTypeMode(16 + i, 8 + i * 2)))
    const reply = await ask(ops, 16)
    motors.clear(); sensors.clear()
    SENSOR_PORTS.forEach((name, i) => {
      const device = reply.data[i * 2]
      const type = sensorTypeFor(device)
      if (type) sensors.set(name, {device, type})
    })
    MOTOR_PORTS.forEach((name, i) => { if (isMotor(reply.data[8 + i * 2])) motors.add(name) })
  }

  function portsSummary() {
    return [
      ...MOTOR_PORTS.filter(name => motors.has(name)).map(name => `${name}:motor`),
      ...SENSOR_PORTS.filter(name => sensors.get(name)?.type && sensors.get(name)!.type !== 'imu').map(name => `${name}:${sensors.get(name)!.type}`),
    ].join(',')
  }

  function ready() {
    emit('SOCER_VER|ev3')
    emit('SOCER3_READY|' + MOTOR_PORTS.filter(name => motors.has(name)).join(','))
    const entries = SENSOR_PORTS.filter(name => sensors.has(name) && sensors.get(name)!.type !== 'imu').map(name => `${name}:${sensors.get(name)!.type}`)
    if ([...sensors.values()].some(s => s.type === 'imu')) entries.push('IMU:imu')
    emit('SOCER_SENSORS|' + entries.join(','))
    emit('SOCER_PORTS|' + portsSummary())
  }

  async function stopAll() {
    linkActive = false
    continuous.clear()
    telemetry.clear()
    await fire([...stopMotors(0x0f, true), ...stopSound()])
  }

  /** Продление аренды непрерывного хода + опрос датчиков; ответ на опрос = подтверждение связи. */
  async function tick() {
    if (closed || polling) return
    const t = now()
    if (linkActive && t - lastCommand > LINK_TIMEOUT_MS) {
      await stopAll().catch(() => {})
      emit('SOCER2_LINK_LOST')
      return
    }
    if (!linkActive || t - lastPoll < POLL_MS) return
    lastPoll = t
    polling = true
    try {
      const ops: number[] = []
      for (const [name, run] of continuous) ops.push(...runForTime(portMask(name), run.percent, LEASE_MS, run.power))
      const reads: {name: string; type: TlcSensorType; offset: number; mode: number}[] = []
      let offset = 0
      for (const [name, sensor] of sensors) {
        const mode = sensor.type === 'color' ? (colorPhase % 2 === 0 ? 2 : 0) : 0
        reads.push({name, type: sensor.type, offset, mode})
        ops.push(...readSi(SENSOR_PORTS.indexOf(name as typeof SENSOR_PORTS[number]), mode, offset))
        offset += 4
      }
      colorPhase++
      const reply = ops.length ? await ask(ops, Math.max(offset, 1)) : await ask(pingOps(), 2)
      if (!linkActive) return
      report(reads, reply.data)
      if (now() - lastAck >= ACK_MS) { lastAck = now(); emit('SOCER2_ACK') }
    } catch {
      // Нет ответа: сессия сама поймёт по отсутствию SOCER2_ACK.
    } finally {
      polling = false
    }
  }

  function report(reads: {name: string; type: TlcSensorType; offset: number; mode: number}[], data: Uint8Array) {
    const dist: string[] = []
    const sns: string[] = []
    for (const read of reads) {
      const value = readFloat(data, read.offset)
      if (!Number.isFinite(value)) continue
      if (read.type === 'ultrasonic') {
        // EV3 отдаёт сантиметры (до 255); TLC ждёт миллиметры, ≥2000 = «ничего не видно».
        const mm = value >= 255 ? 2000 : Math.round(value * 10)
        dist.push(`${read.name}:${mm}`)
      } else if (read.type === 'color') {
        const prev = telemetry.get(read.name) ?? 'c=none&r=0'
        const [c, r] = prev.split('&')
        const next = read.mode === 2 ? `c=${colorName(value)}&${r}` : `${c}&r=${Math.round(value)}`
        telemetry.set(read.name, next)
        sns.push(`${read.name}:${next}`)
      } else if (read.type === 'force') {
        const pressed = value >= 0.5 ? 1 : 0
        sns.push(`${read.name}:p=${pressed}&f=${pressed ? 50 : 0}`)
      } else if (read.type === 'imu') {
        sns.push(`IMU:h=${Math.round(value - gyroOffset)}&p=0&r=0`)
        telemetry.set('IMU', String(value))
      }
    }
    if (dist.length) emit('SOCER_DIST|' + dist.join(','))
    if (sns.length) emit('SOCER_SNS|' + sns.join(','))
  }

  async function process(line: string) {
    if (line === 'h') { await scanPorts(); ready(); return }
    if (line === 'x') { await stopAll(); emit('SOCER2_STOP'); return }
    if (line === 'k') { lastCommand = now(); linkActive = true; return }
    const parts = line.split(',')
    const [cmd, name] = parts
    const ints = parts.slice(2).map(Number)
    if (parts.length < 3 || ints.some(n => !Number.isInteger(n))) return

    if (cmd === 'n' && parts.length === 4) {
      const [frequency, ms, volume] = parts.slice(1).map(Number)
      if (!frequency || !ms || !volume) await fire(stopSound())
      else await fire(playTone(volume, frequency, ms))
      if (linkActive) lastCommand = now()
      return
    }
    if (cmd === 'g' && name === 'IMU' && parts[2] === 'r') {
      const value = Number(telemetry.get('IMU'))
      if (Number.isFinite(value)) gyroOffset = value
      lastCommand = now(); linkActive = true
      return
    }
    if (cmd === 'u') { lastCommand = now(); linkActive = true; return } // У датчиков EV3 нет управляемой подсветки.
    if (!motors.has(name)) return
    const mask = portMask(name)
    const [value, amount] = ints
    if (cmd === 'm' || cmd === 'd') {
      const power = cmd === 'd'
      if (power ? Math.abs(value) > 100 : Math.abs(value) > MAX_SPEED) return
      const percent = power ? value : speedPercent(value)
      if (percent) {
        continuous.set(name, {percent, power})
        await fire(runForTime(mask, percent, LEASE_MS, power))
      } else {
        continuous.delete(name)
        await fire(stopMotors(mask, true))
      }
    } else if (cmd === 'a' && parts.length === 4) {
      if (Math.abs(value) > MAX_SPEED || amount < 0) return
      continuous.delete(name)
      await fire(runForDegrees(mask, speedPercent(value), amount))
    } else if (cmd === 't' && parts.length === 4) {
      if (Math.abs(value) > MAX_SPEED || amount < 0) return
      continuous.delete(name)
      await fire(runForTime(mask, speedPercent(value), amount))
    } else {
      return
    }
    lastCommand = now(); linkActive = true
  }

  return {
    async connect(onLine: (line: string) => void, onDisconnect: () => void) {
      const requestPort = options.requestPort ?? defaultRequestPort
      port = await requestPort()
      await port.open({baudRate: 115200})
      if (!port.readable || !port.writable) throw new Error('Не удалось открыть Bluetooth-порт EV3.')
      reader = port.readable.getReader()
      writer = port.writable.getWriter()
      emit = onLine; lost = onDisconnect; closed = false
      void readLoop()
      // Проверка, что на том конце действительно EV3: он должен ответить на запрос портов.
      try { await scanPorts() } catch {
        await this.disconnect()
        throw new Error('EV3 не ответил. Включите Bluetooth на EV3 и выберите его в списке.')
      }
      timer = every(() => { void tick() }, 50)
      return {hubName: (port as SerialLike & {name?: string | null}).name || 'LEGO EV3'}
    },
    async startHub() { /* На стоковой прошивке запускать нечего. */ },
    async write(line: string) { await process(line.trim()) },
    async disconnect() {
      if (timer !== null) cancelEvery(timer)
      timer = null
      if (writer && !closed) await fire([...stopMotors(0x0f, true), ...stopSound()]).catch(() => {})
      closed = true
      for (const waiting of pending.values()) { clearTimeout(waiting.timer); waiting.reject(new Error('Соединение закрыто')) }
      pending = new Map()
      try { await reader?.cancel() } catch { /* уже закрыт */ }
      reader?.releaseLock(); writer?.releaseLock()
      reader = null; writer = null
      try { await port?.close() } catch { /* уже закрыт */ }
      port = null
      motors.clear(); sensors.clear(); continuous.clear(); telemetry.clear()
      linkActive = false; gyroOffset = 0
    },
  }
}

/** Пустой опрос, когда нечего читать: EV3 всё равно ответит, это и есть проверка связи. */
function pingOps(): number[] {
  return getTypeMode(16, 0)
}

async function defaultRequestPort(): Promise<SerialLike> {
  // В приложении Brick Studio Web Serial нет: EV3 подключается через нативный плагин.
  if (isNativeApp()) return createNativeEv3Port(await loadEv3SerialPlugin())
  const serial = (navigator as Navigator & {serial?: {requestPort(o: unknown): Promise<SerialLike>}}).serial
  if (!serial || !window.isSecureContext) {
    throw new Error('Нужен свежий Chrome с Web Serial (Android или компьютер) и HTTPS.')
  }
  return serial.requestPort({filters: [{bluetoothServiceClassId: SPP_UUID}], allowedBluetoothServiceClassIds: [SPP_UUID]})
}

