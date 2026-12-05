/**
 * EV3 в приложении Brick Studio: в Android WebView нет Web Serial, поэтому байты идут через
 * свой нативный плагин `Ev3Serial` (android/app/src/main/java/com/tlc/robotstudio/Ev3SerialPlugin.java).
 * Здесь он превращается в такой же порт, как у Web Serial, и транспорт EV3 работает без изменений.
 */
import type {SerialLike} from './ev3-transport.ts'

type Handle = {remove(): Promise<void>}
/** Часть плагина, которой мы пользуемся; нужна, чтобы подменять его в тестах. */
export interface Ev3SerialPlugin {
  pickDevice(): Promise<{address: string; name?: string}>
  connect(options: {address: string}): Promise<void>
  write(options: {data: string}): Promise<void>
  disconnect(): Promise<void>
  addListener(event: 'data', listener: (event: {data: string}) => void): Promise<Handle>
  addListener(event: 'disconnected', listener: () => void): Promise<Handle>
}

function toBase64(bytes: Uint8Array) {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text)
}

function fromBase64(data: string) {
  const text = atob(data)
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
  return bytes
}

function nativeError(error: unknown): Error {
  const code = (error as {code?: string})?.code
  const message = error instanceof Error ? error.message : String((error as {message?: string})?.message ?? error)
  if (code === 'CANCELLED') {
    const cancel = new Error(message || 'Подключение отменено.')
    cancel.name = 'AbortError'
    return cancel
  }
  if (code === 'UNIMPLEMENTED' || /not implemented/i.test(message)) {
    return new Error('Обновите приложение Brick Studio: в этой версии нет подключения EV3.')
  }
  return new Error(message || 'Не удалось подключиться к EV3.')
}

/** Порт EV3 поверх нативного плагина: выбор устройства и подключение происходят в `open()`. */
export function createNativeEv3Port(plugin: Ev3SerialPlugin): SerialLike & {name: string | null} {
  const handles: Handle[] = []
  let closeReadable: (() => void) | null = null
  const port: SerialLike & {name: string | null} = {
    name: null,
    readable: null,
    writable: null,
    async open() {
      let device: {address: string; name?: string}
      try {
        device = await plugin.pickDevice()
        let controller!: ReadableStreamDefaultController<Uint8Array>
        const readable = new ReadableStream<Uint8Array>({start(c) { controller = c }})
        closeReadable = () => { try { controller.close() } catch { /* уже закрыт */ } }
        // Слушатели ставим до подключения, чтобы не потерять первые байты.
        handles.push(await plugin.addListener('data', event => {
          try { controller.enqueue(fromBase64(event.data)) } catch { /* поток уже закрыт */ }
        }))
        handles.push(await plugin.addListener('disconnected', () => closeReadable?.()))
        await plugin.connect({address: device.address})
        port.readable = readable
      } catch (error) {
        await port.close()
        throw nativeError(error)
      }
      port.name = device.name ?? null
      port.writable = new WritableStream<Uint8Array>({
        async write(chunk) {
          try { await plugin.write({data: toBase64(chunk)}) } catch (error) { throw nativeError(error) }
        },
      })
    },
    async close() {
      closeReadable?.(); closeReadable = null
      for (const handle of handles.splice(0)) await handle.remove().catch(() => {})
      await plugin.disconnect().catch(() => {})
      port.readable = null
      port.writable = null
    },
  }
  return port
}

/** Плагин из моста Capacitor; подгружаем лениво, чтобы браузер его не тянул. */
export async function loadEv3SerialPlugin(): Promise<Ev3SerialPlugin> {
  const {registerPlugin} = await import('@capacitor/core')
  return registerPlugin<Ev3SerialPlugin>('Ev3Serial')
}
