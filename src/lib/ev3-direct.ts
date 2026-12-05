/**
 * LEGO EV3 «прямые команды» (стоковая прошивка, Bluetooth SPP).
 * Формат кадра: [длина LE16][счётчик LE16][тип][заголовок LE16][опкоды…].
 * Ответ: [длина LE16][счётчик LE16][0x02 ок | 0x04 ошибка][глобальные переменные…].
 */

export const SPP_UUID = '00001101-0000-1000-8000-00805f9b34fb'

export const DIRECT_REPLY = 0x00
export const DIRECT_NO_REPLY = 0x80
export const REPLY_OK = 0x02
export const REPLY_ERROR = 0x04

const OP_SOUND = 0x94
const SOUND_BREAK = 0x00
const SOUND_TONE = 0x01
const OP_INPUT_DEVICE = 0x99
const INPUT_GET_TYPEMODE = 0x05
const OP_INPUT_READ_SI = 0x9a
const OP_OUTPUT_STOP = 0xa3
const OP_OUTPUT_START = 0xa6
const OP_OUTPUT_STEP_SPEED = 0xae
const OP_OUTPUT_TIME_SPEED = 0xaf
const OP_OUTPUT_TIME_POWER = 0xad

export const MOTOR_PORTS = ['A', 'B', 'C', 'D'] as const
export const SENSOR_PORTS = ['1', '2', '3', '4'] as const
export type MotorPort = typeof MOTOR_PORTS[number]
export type SensorPort = typeof SENSOR_PORTS[number]

/** Типы устройств EV3 (lms2012). */
export const DEVICE = {
  NXT_TOUCH: 1,
  LARGE_MOTOR: 7,
  MEDIUM_MOTOR: 8,
  TOUCH: 16,
  COLOR: 29,
  ULTRASONIC: 30,
  GYRO: 32,
  UNKNOWN: 125,
  NONE: 126,
  ERROR: 127,
} as const

export type TlcSensorType = 'ultrasonic' | 'color' | 'force' | 'imu'

export function sensorTypeFor(device: number): TlcSensorType | null {
  if (device === DEVICE.ULTRASONIC) return 'ultrasonic'
  if (device === DEVICE.COLOR) return 'color'
  if (device === DEVICE.TOUCH || device === DEVICE.NXT_TOUCH) return 'force'
  if (device === DEVICE.GYRO) return 'imu'
  return null
}

export function isMotor(device: number) {
  return device === DEVICE.LARGE_MOTOR || device === DEVICE.MEDIUM_MOTOR
}

/** Цвета датчика EV3 в режиме COL-COLOR → имена TLC. */
const COLOR_CODES = ['none', 'black', 'blue', 'green', 'yellow', 'red', 'white', 'none']
export function colorName(code: number) {
  return COLOR_CODES[Math.round(code)] ?? 'none'
}

// ── Кодирование параметров ────────────────────────────────────────────────

/** Константа в самом коротком подходящем формате (LC0/LC1/LC2/LC4). */
export function lc(value: number): number[] {
  const v = Math.trunc(value)
  if (v >= -31 && v <= 31) return [v & 0x3f]
  if (v >= -127 && v <= 127) return [0x81, v & 0xff]
  if (v >= -32767 && v <= 32767) return [0x82, v & 0xff, (v >> 8) & 0xff]
  return [0x83, v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff]
}

/** Глобальная переменная (смещение в байтах в ответе). */
export function gv(offset: number): number[] {
  if (offset < 32) return [0x60 | offset]
  return [0xe1, offset & 0xff]
}

export function portMask(port: string) {
  const i = MOTOR_PORTS.indexOf(port as MotorPort)
  return i < 0 ? 0 : 1 << i
}

const LAYER = lc(0)
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)))

/** Скорость TLC (град/с, ±1000) → процент EV3 (±100). Большой мотор ≈ 10 град/с на 1 %. */
export function speedPercent(degPerSec: number) {
  return clamp(degPerSec / 10, -100, 100)
}

// ── Опкоды ────────────────────────────────────────────────────────────────

export function stopMotors(mask: number, brake = true): number[] {
  return [OP_OUTPUT_STOP, ...LAYER, ...lc(mask), ...lc(brake ? 1 : 0)]
}

/** Мотор крутится `ms` мс и тормозит: используется и как «аренда» для непрерывного хода. */
export function runForTime(mask: number, percent: number, ms: number, power = false): number[] {
  const op = power ? OP_OUTPUT_TIME_POWER : OP_OUTPUT_TIME_SPEED
  return [op, ...LAYER, ...lc(mask), ...lc(clamp(percent, -100, 100)), ...lc(0), ...lc(Math.max(0, Math.round(ms))), ...lc(0), ...lc(1),
    OP_OUTPUT_START, ...LAYER, ...lc(mask)]
}

export function runForDegrees(mask: number, percent: number, degrees: number): number[] {
  return [OP_OUTPUT_STEP_SPEED, ...LAYER, ...lc(mask), ...lc(clamp(percent, -100, 100)), ...lc(0), ...lc(Math.max(0, Math.round(degrees))), ...lc(0), ...lc(1),
    OP_OUTPUT_START, ...LAYER, ...lc(mask)]
}

export function playTone(volume: number, frequency: number, ms: number): number[] {
  return [OP_SOUND, SOUND_TONE, ...lc(clamp(volume, 0, 100)), ...lc(clamp(frequency, 0, 20000)), ...lc(clamp(ms, 0, 10000))]
}

export function stopSound(): number[] {
  return [OP_SOUND, SOUND_BREAK]
}

/** Тип и режим устройства на порту; port 0–3 — датчики 1–4, 16–19 — моторы A–D. */
export function getTypeMode(port: number, offset: number): number[] {
  return [OP_INPUT_DEVICE, INPUT_GET_TYPEMODE, ...LAYER, ...lc(port), ...gv(offset), ...gv(offset + 1)]
}

/** Значение датчика в единицах SI (float32) в выбранном режиме. */
export function readSi(port: number, mode: number, offset: number): number[] {
  return [OP_INPUT_READ_SI, ...LAYER, ...lc(port), ...lc(0), ...lc(mode), ...gv(offset)]
}

// ── Кадры ─────────────────────────────────────────────────────────────────

export function frame(counter: number, ops: number[], globals = 0, reply = globals > 0): Uint8Array {
  const body = [counter & 0xff, (counter >> 8) & 0xff, reply ? DIRECT_REPLY : DIRECT_NO_REPLY, globals & 0xff, (globals >> 8) & 0x03, ...ops]
  return Uint8Array.from([body.length & 0xff, (body.length >> 8) & 0xff, ...body])
}

export type Reply = {counter: number; ok: boolean; data: Uint8Array}

/** Собирает ответы из потока байтов; возвращает разобранные кадры и хвост. */
export function splitReplies(buffer: Uint8Array): {replies: Reply[]; rest: Uint8Array} {
  const replies: Reply[] = []
  let offset = 0
  while (buffer.length - offset >= 2) {
    const length = buffer[offset] | (buffer[offset + 1] << 8)
    if (length < 3 || length > 1024) { offset = buffer.length; break }
    if (buffer.length - offset - 2 < length) break
    const body = buffer.subarray(offset + 2, offset + 2 + length)
    replies.push({counter: body[0] | (body[1] << 8), ok: body[2] === REPLY_OK, data: body.slice(3)})
    offset += 2 + length
  }
  return {replies, rest: buffer.slice(offset)}
}

export function readFloat(data: Uint8Array, offset: number) {
  if (data.length < offset + 4) return NaN
  return new DataView(data.buffer, data.byteOffset + offset, 4).getFloat32(0, true)
}
