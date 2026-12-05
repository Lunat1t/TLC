import assert from 'node:assert/strict'
import test from 'node:test'
import {frame, lc, gv, splitReplies, runForDegrees, stopMotors, playTone, readFloat, speedPercent, colorName, DEVICE} from '../src/lib/ev3-direct.ts'
import {createEv3BluetoothTransport, type SerialLike} from '../src/lib/ev3-transport.ts'

test('parameter encoding follows LC0/LC1/LC2 and global variable formats', () => {
  assert.deepEqual(lc(0), [0x00])
  assert.deepEqual(lc(31), [0x1f])
  assert.deepEqual(lc(-1), [0x3f])
  assert.deepEqual(lc(100), [0x81, 100])
  assert.deepEqual(lc(-100), [0x81, 0x9c])
  assert.deepEqual(lc(720), [0x82, 0xd0, 0x02])
  assert.deepEqual(lc(100000), [0x83, 0xa0, 0x86, 0x01, 0x00])
  assert.deepEqual(gv(0), [0x60])
  assert.deepEqual(gv(4), [0x64])
  assert.deepEqual(gv(40), [0xe1, 40])
})

test('frame has length, counter, type and global header', () => {
  // Известный пример: стоп всех моторов с тормозом, без ответа.
  const bytes = frame(0x2a, stopMotors(0x0f, true))
  assert.deepEqual([...bytes], [0x09, 0x00, 0x2a, 0x00, 0x80, 0x00, 0x00, 0xa3, 0x00, 0x0f, 0x01])
  const withReply = frame(1, [0x01], 16)
  assert.equal(withReply[4], 0x00)
  assert.equal(withReply[5], 16)
})

test('motor and sound opcodes', () => {
  assert.deepEqual(runForDegrees(0b0010, -50, 360), [0xae, 0x00, 0x02, 0x81, 0xce, 0x00, 0x82, 0x68, 0x01, 0x00, 0x01, 0xa6, 0x00, 0x02])
  assert.deepEqual(playTone(50, 440, 200), [0x94, 0x01, 0x81, 50, 0x82, 0xb8, 0x01, 0x82, 200, 0x00])
  assert.equal(speedPercent(1000), 100)
  assert.equal(speedPercent(-2000), -100)
  assert.equal(speedPercent(255), 26)
  assert.equal(colorName(5), 'red')
  assert.equal(colorName(42), 'none')
})

test('splitReplies handles partial and multiple frames', () => {
  const a = [0x05, 0x00, 0x01, 0x00, 0x02, 0xaa, 0xbb]
  const b = [0x03, 0x00, 0x02, 0x00, 0x04]
  const first = splitReplies(Uint8Array.from([...a, ...b.slice(0, 2)]))
  assert.equal(first.replies.length, 1)
  assert.deepEqual([...first.replies[0].data], [0xaa, 0xbb])
  assert.equal(first.rest.length, 2)
  const second = splitReplies(Uint8Array.from([...first.rest, ...b.slice(2)]))
  assert.equal(second.replies[0].counter, 2)
  assert.equal(second.replies[0].ok, false)
})

/** Поддельный EV3: отвечает на кадры с ответом, отдавая заданные порты и значения датчиков. */
function fakeEv3(devices: {sensors: number[]; motors: number[]}, values: Record<number, number> = {}) {
  const sent: Uint8Array[] = []
  let push: ((chunk: Uint8Array) => void) | null = null
  const readable = new ReadableStream<Uint8Array>({start(controller) { push = chunk => controller.enqueue(chunk) }})
  const writable = new WritableStream<Uint8Array>({
    write(chunk) {
      sent.push(chunk)
      if (chunk[4] !== 0x00) return
      const globals = chunk[5] | ((chunk[6] & 0x03) << 8)
      const data = new Uint8Array(globals)
      const ops = chunk.subarray(7)
      if (ops[0] === 0x99) {
        devices.sensors.forEach((type, i) => { data[i * 2] = type })
        devices.motors.forEach((type, i) => { data[8 + i * 2] = type })
      } else {
        const view = new DataView(data.buffer)
        for (let offset = 0; offset + 4 <= globals; offset += 4) view.setFloat32(offset, values[offset] ?? 0, true)
      }
      const body = [chunk[2], chunk[3], 0x02, ...data]
      push?.(Uint8Array.from([body.length & 0xff, body.length >> 8, ...body]))
    },
  })
  const port: SerialLike = {open: async () => {}, close: async () => {}, readable, writable}
  return {port, sent}
}

function harness(fake: ReturnType<typeof fakeEv3>) {
  let clock = 0
  let ticker: (() => void) | null = null
  const lines: string[] = []
  let lost = false
  const transport = createEv3BluetoothTransport({
    requestPort: async () => fake.port,
    now: () => clock,
    setInterval: fn => { ticker = fn; return 1 },
    clearInterval: () => { ticker = null },
  })
  return {
    transport, lines,
    get lost() { return lost },
    connect: () => transport.connect(line => lines.push(line), () => { lost = true }),
    advance: async (ms: number) => { clock += ms; ticker?.(); await new Promise(r => setTimeout(r, 5)) },
  }
}

const N = DEVICE.NONE

test('hello reports motors, sensors and ports like hub_program.py', async () => {
  const fake = fakeEv3({sensors: [DEVICE.TOUCH, N, DEVICE.COLOR, DEVICE.ULTRASONIC], motors: [DEVICE.LARGE_MOTOR, N, DEVICE.MEDIUM_MOTOR, N]})
  const h = harness(fake)
  assert.deepEqual(await h.connect(), {hubName: 'LEGO EV3'})
  await h.transport.write('h\n')
  assert.deepEqual(h.lines, [
    'SOCER_VER|ev3',
    'SOCER3_READY|A,C',
    'SOCER_SENSORS|1:force,3:color,4:ultrasonic',
    'SOCER_PORTS|A:motor,C:motor,1:force,3:color,4:ultrasonic',
  ])
  await h.transport.disconnect()
})

test('motor commands map to EV3 opcodes; unknown ports are ignored', async () => {
  const fake = fakeEv3({sensors: [N, N, N, N], motors: [DEVICE.LARGE_MOTOR, DEVICE.LARGE_MOTOR, N, N]})
  const h = harness(fake)
  await h.connect(); await h.transport.write('h\n')
  const before = fake.sent.length
  await h.transport.write('m,A,500\n')
  await h.transport.write('a,B,-300,90\n')
  await h.transport.write('m,C,500\n')
  await h.transport.write('m,A,0\n')
  const ops = fake.sent.slice(before).map(bytes => bytes[7])
  assert.deepEqual(ops, [0xaf, 0xae, 0xa3])
  await h.transport.disconnect()
})

test('stop acknowledges with SOCER2_STOP and stops all outputs', async () => {
  const fake = fakeEv3({sensors: [N, N, N, N], motors: [DEVICE.LARGE_MOTOR, N, N, N]})
  const h = harness(fake)
  await h.connect(); await h.transport.write('h\n')
  await h.transport.write('x\n')
  assert.equal(h.lines.at(-1), 'SOCER2_STOP')
  const last = fake.sent.at(-1)!
  assert.deepEqual([...last.subarray(7, 11)], [0xa3, 0x00, 0x0f, 0x01])
  await h.transport.disconnect()
})

test('while linked, polling renews motor lease, reports sensors and acks', async () => {
  const fake = fakeEv3({sensors: [DEVICE.ULTRASONIC, DEVICE.TOUCH, N, N], motors: [DEVICE.LARGE_MOTOR, N, N, N]}, {0: 37.5, 4: 1})
  const h = harness(fake)
  await h.connect(); await h.transport.write('h\n')
  await h.transport.write('k\n')
  await h.transport.write('m,A,300\n')
  h.lines.length = 0
  await h.advance(300)
  assert.ok(h.lines.includes('SOCER_DIST|1:375'))
  assert.ok(h.lines.includes('SOCER_SNS|2:p=1&f=50'))
  assert.ok(h.lines.includes('SOCER2_ACK'))
  const poll = fake.sent.at(-1)!
  assert.equal(poll[7], 0xaf, 'lease renewal comes first in the poll frame')
  await h.transport.disconnect()
})

test('no heartbeat for 2 s stops motors and reports link lost', async () => {
  const fake = fakeEv3({sensors: [N, N, N, N], motors: [DEVICE.LARGE_MOTOR, N, N, N]})
  const h = harness(fake)
  await h.connect(); await h.transport.write('h\n')
  await h.transport.write('m,A,300\n')
  await h.advance(2100)
  assert.equal(h.lines.at(-1), 'SOCER2_LINK_LOST')
  await h.transport.disconnect()
})

test('readFloat decodes little-endian float32', () => {
  const data = new Uint8Array(4)
  new DataView(data.buffer).setFloat32(0, 12.5, true)
  assert.equal(readFloat(data, 0), 12.5)
  assert.ok(Number.isNaN(readFloat(data, 2)))
})

test('EV3 sensor blocks use ports 1–4; SPIKE keeps C–F', async () => {
  const {compileSensorBlock, sensorPortsFor} = await import('../public/block-registry.js')
  assert.deepEqual([...sensorPortsFor('ev3')], ['1', '2', '3', '4'])
  assert.deepEqual([...sensorPortsFor('spike')], ['C', 'D', 'E', 'F'])
  const block = {id: 's', type: 'sensor', sensorType: 'ultrasonic', sensorPort: '2', sensorOp: 'lt', sensorDistance: 20, sensorModules: ['threshold']}
  const ev3 = compileSensorBlock(block, {hub: 'ev3', inCondition: true})
  assert.deepEqual(ev3.usedSensorPorts, ['2'])
  assert.ok(!ev3.errors.some((e: {code: string}) => e.code === 'invalid-sensor-port'))
  const spike = compileSensorBlock(block, {hub: 'spike', inCondition: true})
  assert.ok(spike.errors.some((e: {code: string}) => e.code === 'invalid-sensor-port'))
  const wrongOnEv3 = compileSensorBlock({...block, sensorPort: 'C'}, {hub: 'ev3', inCondition: true})
  assert.equal(wrongOnEv3.errors.find((e: {code: string}) => e.code === 'invalid-sensor-port')?.message, 'Выберите порт 1–4')
})

test('EV3 workspace: new sensors default to port 1, Python uses Port.S1 and TouchSensor', async () => {
  const {addBlock, readBlocks, generatePybricks} = await import('../src/lib/workspace.ts')
  const blocks = addBlock([], 's', 0, 0, 'sensor', 'ev3')
  assert.equal(blocks[0].sensorPort, '1')
  // Старый блок с портом SPIKE в проекте EV3 переносится на порт 1.
  const read = readBlocks({blocks: [{...blocks[0], sensorPort: 'E'}]}, 'ev3')
  assert.equal(read[0].sensorPort, '1')
  const code = generatePybricks([{...blocks[0], sensorType: 'force', sensorModules: ['pressed'], sensorPort: '3'}], 'ev3')
  assert.match(code, /sensor_3 = TouchSensor\(Port\.S3\)/)
  assert.doesNotMatch(code, /Port\.3\b/)
})

/** Поддельный нативный плагин Ev3Serial: отвечает как EV3 через события `data`. */
function fakePlugin(options: {pick?: () => Promise<{address: string; name?: string}>; unimplemented?: boolean} = {}) {
  const listeners: Record<string, ((event: any) => void)[]> = {data: [], disconnected: []}
  const calls: string[] = []
  const plugin = {
    async pickDevice() {
      if (options.unimplemented) throw Object.assign(new Error('"Ev3Serial" plugin is not implemented on android'), {code: 'UNIMPLEMENTED'})
      calls.push('pick'); return options.pick ? options.pick() : {address: '00:16:53:00:00:01', name: 'EV3'}
    },
    async connect({address}: {address: string}) { calls.push('connect ' + address) },
    async disconnect() { calls.push('disconnect') },
    async write({data}: {data: string}) {
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
      calls.push('write ' + bytes[7].toString(16))
      if (bytes[4] !== 0x00) return
      const globals = bytes[5]
      const payload = new Uint8Array(globals)
      if (bytes[7] === 0x99) payload[8] = DEVICE.LARGE_MOTOR // мотор на порту A
      const body = [bytes[2], bytes[3], 0x02, ...payload]
      const reply = Uint8Array.from([body.length & 0xff, body.length >> 8, ...body])
      // Ответ приходит кусками, как из Bluetooth-сокета.
      for (const part of [reply.slice(0, 3), reply.slice(3)]) {
        const text = btoa(String.fromCharCode(...part))
        queueMicrotask(() => listeners.data.forEach(fn => fn({data: text})))
      }
    },
    async addListener(event: string, fn: (event: any) => void) {
      listeners[event].push(fn)
      return {remove: async () => { listeners[event] = listeners[event].filter(x => x !== fn) }}
    },
  }
  return {plugin, calls, drop: () => listeners.disconnected.forEach(fn => fn({}))}
}

test('app: EV3 connects through the native plugin and keeps the device name', async () => {
  const {createNativeEv3Port} = await import('../src/lib/native-ev3-serial.ts')
  const fake = fakePlugin({pick: async () => ({address: '00:16:53:00:00:01', name: 'Robot-7'})})
  const lines: string[] = []
  let lost = false
  const transport = createEv3BluetoothTransport({requestPort: async () => createNativeEv3Port(fake.plugin as any), setInterval: () => 1, clearInterval: () => {}})
  assert.deepEqual(await transport.connect(line => lines.push(line), () => { lost = true }), {hubName: 'Robot-7'})
  assert.deepEqual(fake.calls.slice(0, 2), ['pick', 'connect 00:16:53:00:00:01'])
  await transport.write('h\n')
  assert.equal(lines[1], 'SOCER3_READY|A')
  fake.drop()
  await new Promise(r => setTimeout(r, 5))
  assert.equal(lost, true, 'disconnected event reaches the session')
  await transport.disconnect()
  assert.ok(fake.calls.includes('disconnect'))
})

test('app: cancel in the picker is a cancel, old app asks to update', async () => {
  const {createNativeEv3Port} = await import('../src/lib/native-ev3-serial.ts')
  const cancelled = fakePlugin({pick: async () => { throw Object.assign(new Error('Подключение отменено.'), {code: 'CANCELLED'}) }})
  const port = createNativeEv3Port(cancelled.plugin as any)
  await assert.rejects(port.open({baudRate: 115200}), (error: Error) => error.name === 'AbortError')
  const old = createNativeEv3Port(fakePlugin({unimplemented: true}).plugin as any)
  await assert.rejects(old.open({baudRate: 115200}), /Обновите приложение Brick Studio/)
})
