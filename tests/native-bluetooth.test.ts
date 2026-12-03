import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createNativeBluetooth, isNativeApp, type BleClientLike } from '../src/lib/native-bluetooth.ts'

const SERVICE = 'c5f50001-8280-46da-89f4-6d8051e4aeef'
const COMMAND = 'c5f50002-8280-46da-89f4-6d8051e4aeef'

function fakeClient(options: { enabled?: boolean } = {}) {
  const calls: string[] = []
  let notify: ((value: DataView) => void) | null = null
  let onDisconnect: (() => void) | null = null
  const client: BleClientLike = {
    async initialize(o) { calls.push('initialize:' + JSON.stringify(o)) },
    async isEnabled() { return options.enabled !== false },
    async requestEnable() { calls.push('requestEnable') },
    async requestDevice(o) { calls.push('requestDevice:' + o.services.join(',')); return { deviceId: 'AA:BB', name: 'Hub' } },
    async connect(id, cb) { calls.push('connect:' + id); onDisconnect = cb ? () => cb(id) : null },
    async disconnect(id) { calls.push('disconnect:' + id) },
    async read(id, s, c) { calls.push(`read:${id}:${s}:${c}`); return new DataView(new Uint8Array([1, 2, 3]).buffer) },
    async write(id, s, c, v) { calls.push(`write:${id}:${c}:${Array.from(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)).join(',')}`) },
    async startNotifications(id, s, c, cb) { calls.push('start:' + c); notify = cb },
    async stopNotifications(id, s, c) { calls.push('stop:' + c) },
  }
  return { client, calls, emit: (bytes: number[]) => notify?.(new DataView(new Uint8Array(bytes).buffer)), drop: () => onDisconnect?.() }
}

test('native bluetooth looks like Web Bluetooth to the hub transport', async () => {
  const fake = fakeClient()
  const device = await createNativeBluetooth(fake.client).requestDevice({ filters: [{ services: [SERVICE] }] })
  assert.equal(device.name, 'Hub')
  assert.ok(fake.calls.includes('initialize:{"androidNeverForLocation":true}'))
  assert.ok(fake.calls.includes('requestDevice:' + SERVICE))

  const server = await device.gatt.connect()
  assert.equal(device.gatt.connected, true)
  const service = await server.getPrimaryService(SERVICE)
  const characteristic = await service.getCharacteristic(COMMAND)

  // Запись уходит с тем же срезом байтов, даже если Uint8Array смотрит на часть буфера.
  const backing = new Uint8Array([9, 9, 5, 6, 7, 9])
  await characteristic.writeValueWithResponse(backing.subarray(2, 5))
  assert.ok(fake.calls.includes(`write:AA:BB:${COMMAND}:5,6,7`))

  // Уведомления приходят так же, как в Web Bluetooth: event.target.value.
  const seen: number[][] = []
  const handler = (event: { target: { value: DataView } }) => seen.push(Array.from(new Uint8Array(event.target.value.buffer)))
  characteristic.addEventListener('characteristicvaluechanged', handler)
  const active = await characteristic.startNotifications()
  assert.equal(active, characteristic)
  fake.emit([4, 5])
  characteristic.removeEventListener('characteristicvaluechanged', handler)
  fake.emit([6])
  assert.deepEqual(seen, [[4, 5]])
})

test('native bluetooth reports link loss and disconnects explicitly', async () => {
  const fake = fakeClient()
  const device = await createNativeBluetooth(fake.client).requestDevice({ filters: [{ services: [SERVICE] }] })
  let lost = 0
  const onLost = () => { lost += 1 }
  device.addEventListener('gattserverdisconnected', onLost)
  await device.gatt.connect()
  fake.drop()
  assert.equal(lost, 1)
  assert.equal(device.gatt.connected, false)

  device.removeEventListener('gattserverdisconnected', onLost)
  await device.gatt.connect()
  fake.drop()
  assert.equal(lost, 1)
  device.gatt.disconnect()
  assert.ok(fake.calls.includes('disconnect:AA:BB'))
})

test('native bluetooth asks to turn Bluetooth on and only inside the app', async () => {
  const fake = fakeClient({ enabled: false })
  await createNativeBluetooth(fake.client).requestDevice({ filters: [{ services: [SERVICE] }] })
  assert.ok(fake.calls.includes('requestEnable'))
  assert.equal(isNativeApp(), false)
})

test('android manifest keeps location permissions the plugin requests on Android 11 and older', () => {
  const manifest = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8')
  for (const name of ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION']) {
    const line = manifest.split('\n').find((l) => l.includes(`android.permission.${name}"`))
    assert.ok(line, `${name} объявлено`)
    assert.ok(!line.includes('tools:node="remove"'), `${name} не удалено`)
    assert.ok(line.includes('android:maxSdkVersion="30"'), `${name} только до Android 11`)
  }
})
