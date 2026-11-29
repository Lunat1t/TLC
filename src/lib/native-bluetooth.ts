/**
 * Bluetooth для приложения Brick Studio на Capacitor.
 *
 * В Android WebView нет Web Bluetooth. Поэтому в приложении вместо `navigator.bluetooth` отдаём объект,
 * который повторяет нужную часть его интерфейса поверх плагина `@capacitor-community/bluetooth-le`.
 * Протокол Pybricks и вся логика связи в `controller-runtime.ts` остаются прежними: меняется только транспорт.
 * В обычном браузере по-прежнему работает настоящий Web Bluetooth.
 */

type Listener = (event: { target: { value: DataView } }) => void

/** Часть `BleClient` из плагина, которой мы пользуемся; нужна, чтобы подменять её в тестах. */
export interface BleClientLike {
  initialize(options?: { androidNeverForLocation?: boolean }): Promise<void>
  isEnabled(): Promise<boolean>
  requestEnable(): Promise<void>
  requestDevice(options: { services: string[] }): Promise<{ deviceId: string; name?: string }>
  connect(deviceId: string, onDisconnect?: (deviceId: string) => void): Promise<void>
  disconnect(deviceId: string): Promise<void>
  read(deviceId: string, service: string, characteristic: string): Promise<DataView>
  write(deviceId: string, service: string, characteristic: string, value: DataView): Promise<void>
  startNotifications(deviceId: string, service: string, characteristic: string, callback: (value: DataView) => void): Promise<void>
  stopNotifications(deviceId: string, service: string, characteristic: string): Promise<void>
}

/** Запущен ли сайт внутри приложения Capacitor (там есть нативный мост). */
export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false
  const capacitor = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
  return capacitor?.isNativePlatform?.() === true
}

function makeCharacteristic(client: BleClientLike, deviceId: string, service: string, uuid: string) {
  const listeners = new Set<Listener>()
  const characteristic = {
    readValue: () => client.read(deviceId, service, uuid),
    async writeValueWithResponse(bytes: Uint8Array) {
      await client.write(deviceId, service, uuid, new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength))
    },
    addEventListener(type: string, listener: Listener) {
      if (type === "characteristicvaluechanged") listeners.add(listener)
    },
    removeEventListener(type: string, listener: Listener) {
      if (type === "characteristicvaluechanged") listeners.delete(listener)
    },
    async startNotifications() {
      await client.startNotifications(deviceId, service, uuid, (value) => {
        for (const listener of [...listeners]) listener({ target: { value } })
      })
      return characteristic
    },
    async stopNotifications() {
      await client.stopNotifications(deviceId, service, uuid).catch(() => {})
    },
  }
  return characteristic
}

function makeDevice(client: BleClientLike, info: { deviceId: string; name?: string }) {
  const disconnectListeners = new Set<() => void>()
  const device = {
    name: info.name,
    gatt: {
      connected: false,
      async connect() {
        await client.connect(info.deviceId, () => {
          device.gatt.connected = false
          for (const listener of [...disconnectListeners]) listener()
        })
        device.gatt.connected = true
        return {
          async getPrimaryService(service: string) {
            return {
              async getCharacteristic(uuid: string) {
                return makeCharacteristic(client, info.deviceId, service, uuid)
              },
            }
          },
        }
      },
      disconnect() {
        device.gatt.connected = false
        void client.disconnect(info.deviceId).catch(() => {})
      },
    },
    addEventListener(type: string, listener: () => void) {
      if (type === "gattserverdisconnected") disconnectListeners.add(listener)
    },
    removeEventListener(type: string, listener: () => void) {
      if (type === "gattserverdisconnected") disconnectListeners.delete(listener)
    },
  }
  return device
}

/** Объект с тем же интерфейсом, что `navigator.bluetooth`, поверх плагина Capacitor. */
export function createNativeBluetooth(client: BleClientLike) {
  return {
    async requestDevice(options: { filters?: { services?: string[] }[] }) {
      const services = options.filters?.flatMap((filter) => filter.services ?? []) ?? []
      // Сканировать геолокацию не нужно: хабы ищем только по службе Pybricks.
      await client.initialize({ androidNeverForLocation: true })
      if (!(await client.isEnabled())) await client.requestEnable()
      return makeDevice(client, await client.requestDevice({ services }))
    },
  }
}

/** Лениво подгружаем плагин, чтобы браузер и тесты его не тянули. */
function lazyNativeClient(): BleClientLike {
  let loaded: Promise<BleClientLike> | null = null
  const load = () => (loaded ??= import("@capacitor-community/bluetooth-le").then((module) => module.BleClient as unknown as BleClientLike))
  return new Proxy({} as BleClientLike, {
    get: (_target, method: string) => async (...args: unknown[]) => {
      const client = await load()
      return (client[method as keyof BleClientLike] as (...a: unknown[]) => unknown)(...args)
    },
  })
}

/** Bluetooth текущей среды: плагин в приложении, `navigator.bluetooth` в браузере, иначе `null`. */
export function getBluetooth(): { requestDevice(options: { filters?: { services?: string[] }[] }): Promise<any> } | null {
  if (isNativeApp()) return createNativeBluetooth(lazyNativeClient())
  if (typeof navigator === "undefined" || typeof window === "undefined" || !window.isSecureContext) return null
  return (navigator as Navigator & { bluetooth?: any }).bluetooth ?? null
}

export function bluetoothAvailable(): boolean {
  return getBluetooth() !== null
}
