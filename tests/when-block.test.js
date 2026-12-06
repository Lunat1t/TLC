import assert from 'node:assert/strict';
import test from 'node:test';
import {
  acceptsBranch, addBlock, attachChain, conditionSlotX, generatePybricks, hasConditionSlot,
  isContainerType, readBlocks, snapTargetInfo,
} from '../src/lib/workspace.ts';
import {compileControllerProgram, controllerRuntimeErrors, describeAction} from '../public/controller-program.js';
import {createControllerSession} from '../src/lib/controller-runtime.ts';
import {migrateControlWorkspace} from '../src/lib/control-workspace.ts';

const colorSensor = (extra = {}) => ({id: 'c', type: 'sensor', x: 0, y: 0, sensorType: 'color', sensorPort: 'E', sensorColor: 'blue', sensorModules: ['color'], ...extra});
const distanceSensor = (extra = {}) => ({id: 'c', type: 'sensor', x: 0, y: 0, sensorType: 'ultrasonic', sensorPort: 'C', sensorOp: 'lt', sensorDistance: 20, sensorModules: ['threshold'], ...extra});
const motor = (extra = {}) => ({id: 'm', type: 'drive', x: 0, y: 58, motor: 'D', direction: 'forward', modules: [], speed: 360, power: 50, value: 1, unit: 'rotations', ...extra});
const whenProgram = ({condition = colorSensor({parentId: 'w', branch: 'condition'}), body = [motor({parentId: 'w'})], extra = []} = {}) =>
  readBlocks({blocks: [{id: 'w', type: 'when', x: 0, y: 0}, ...(condition ? [condition] : []), ...body, ...extra]}, 'spike');
const compile = (blocks) => compileControllerProgram({hub: 'spike', workspace: {blocks}});

test('a new "when" block is a root with a sensor slot and no body', () => {
  const [when] = addBlock([], 'w', 10, 20, 'when');
  assert.equal(when.type, 'when');
  assert.ok(hasConditionSlot('when') && !isContainerType('when'));
  assert.equal(acceptsBranch(when, 'condition', 'sensor'), true);
  assert.equal(acceptsBranch(when, 'condition', 'var-check'), true);
  assert.equal(acceptsBranch(when, 'condition', 'drive'), false);
  assert.equal(acceptsBranch(when, 'body', 'drive'), false);
  assert.ok(conditionSlotX('when') > 0);
});

test('"when" survives reading, keeps its sensor and the chain below it, and is never nested', () => {
  const blocks = whenProgram();
  assert.deepEqual(blocks.map(b => b.type).sort(), ['drive', 'sensor', 'when']);
  const nested = readBlocks({blocks: [
    {id: 's', type: 'start', x: 0, y: 0},
    {id: 'w', type: 'when', x: 0, y: 58, parentId: 's'},
  ]}, 'spike');
  assert.equal(nested.find(b => b.id === 'w').parentId, undefined, '«Когда» не встаёт под другие блоки');
});

test('a sensor snaps into the "when" slot, and "when" itself cannot snap under another block', () => {
  const blocks = [{id: 'w', type: 'when', x: 100, y: 100}, colorSensor({x: 500, y: 500})];
  const target = snapTargetInfo(blocks, 'c', 100 + conditionSlotX('when'), 111);
  assert.deepEqual(target, {id: 'w', branch: 'condition'});
  const attached = attachChain(blocks, 'c', 'w', 'condition');
  assert.equal(attached.find(b => b.id === 'c').parentId, 'w');
  const withStart = [{id: 's', type: 'start', x: 0, y: 0}, {id: 'w', type: 'when', x: 400, y: 400}];
  assert.equal(snapTargetInfo(withStart, 'w', 0, 54), null);
  assert.equal(attachChain(withStart, 'w', 's'), withStart);
});

test('control workspace keeps "when" blocks instead of dropping them as unknown', () => {
  const project = {id: 'p', hub: 'spike', workspace: {blocks: [{id: 'w', type: 'when', x: 0, y: 0}, motor({parentId: 'w'})]}};
  const {project: migrated, changed} = migrateControlWorkspace(project);
  assert.equal(changed, false);
  assert.equal(migrated.workspace.blocks.length, 2);
});

test('compile: "when" becomes a watcher with its condition, setup and actions', () => {
  const program = compile(whenProgram());
  assert.deepEqual(program.errors, []);
  assert.equal(program.startup.length, 0);
  assert.equal(program.watchers.length, 1);
  const [watcher] = program.watchers;
  assert.equal(watcher.kind, 'when');
  assert.equal(watcher.sourceBlockId, 'w');
  assert.deepEqual(watcher.condition.checks, [{kind: 'color', port: 'E', color: 'blue'}]);
  assert.ok(watcher.actions.some(a => a.port === 'D'), 'действия под «Когда» попали в наблюдатель');
  assert.deepEqual(program.sensorPorts, ['E']);
  assert.match(describeAction(watcher), /^Когда E: цвет=blue/);
});

test('compile: a variable can be the "when" condition', () => {
  const program = compile(whenProgram({condition: {id: 'v', type: 'var-check', x: 0, y: 0, parentId: 'w', branch: 'condition', variable: 'счёт', compare: 'gt', amount: 2}}));
  assert.deepEqual(program.errors, []);
  assert.deepEqual(program.watchers[0].condition, {variable: 'счёт', op: 'gt', value: 2});
});

test('compile: "when" without a sensor says what to do and does not make a silent watcher', () => {
  const program = compile(whenProgram({condition: null}));
  assert.ok(program.errors.some(e => e.code === 'missing-sensor' && e.blockId === 'w' && e.scope === 'startup'));
  assert.equal(program.watchers.length, 0);
});

test('compile: an empty "when" only warns, and "when" runs next to "on start"', () => {
  const empty = compile(whenProgram({body: []}));
  assert.ok(empty.errors.some(e => e.code === 'empty-handler' && e.severity === 'warning'));
  assert.equal(empty.watchers.length, 1);
  const both = compile(whenProgram({extra: [
    {id: 's', type: 'start', x: 600, y: 0},
    motor({id: 'm2', parentId: 's', x: 600, y: 58, motor: 'A'}),
  ]}));
  assert.deepEqual(both.errors, []);
  assert.equal(both.startup.length > 0, true);
  assert.equal(both.watchers.length, 1);
});

test('compile: several "when" blocks make several watchers', () => {
  const program = compile(whenProgram({extra: [
    {id: 'w2', type: 'when', x: 600, y: 0},
    distanceSensor({id: 'c2', parentId: 'w2', branch: 'condition', x: 700, y: 11}),
    motor({id: 'm2', parentId: 'w2', x: 600, y: 58, motor: 'A'}),
  ]}));
  assert.deepEqual(program.errors, []);
  assert.deepEqual(program.watchers.map(w => w.sourceBlockId), ['w', 'w2']);
});

test('runtime errors see the sensor port of a watcher', () => {
  const program = compile(whenProgram());
  const errors = controllerRuntimeErrors(
    {...program, handlers: program.watchers.map(w => ({button: 'up', event: 'pressed', sourceBlockId: w.sourceBlockId, actions: [w]}))},
    3, new Set(['D']), new Set([]), {},
  );
  assert.ok(errors.some(e => e.code === 'missing-sensor-port' && e.message.includes('E')));
});

test('export: "when" is not run by the exported Python and says so; alone it exports the live controller', () => {
  const mixed = readBlocks({blocks: [
    {id: 's', type: 'start', x: 0, y: 0},
    motor({id: 'a', parentId: 's', motor: 'A', modules: ['travel']}),
    {id: 'w', type: 'when', x: 600, y: 0},
    motor({id: 'b', parentId: 'w', x: 600, y: 58, motor: 'B', modules: ['travel']}),
  ]}, 'spike');
  const code = generatePybricks(mixed, 'spike');
  assert.match(code, /# Блок «Когда» здесь не выполняется/);
  assert.match(code, /motor_a\.run_angle/);
  assert.doesNotMatch(code, /motor_b\.run_angle/);
  assert.match(generatePybricks(whenProgram(), 'spike'), /Экранный пульт TLC/);
  assert.throws(() => generatePybricks(whenProgram({body: []}), 'spike'), /блок движения/);
});

// --- исполнение на тестовом транспорте ---
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
function fakeTransport() {
  let onLine; const writes = [];
  return {
    writes,
    connect: async (fn) => { onLine = fn; },
    startHub: async () => {},
    write: async (line) => { writes.push(line); if (line === 'h\n') onLine('SOCER3_READY|A'); if (line === 'x\n') onLine('SOCER2_STOP'); },
    disconnect: async () => {},
  };
}
const watcher = (extra = {}) => ({
  kind: 'when', sourceBlockId: 'w', condition: {port: 'C', op: 'lt', cm: 20}, setupActions: [],
  actions: [{kind: 'run', port: 'A', speed: 100}], ...extra,
});
const liveProgram = (watchers, startup = []) => ({projectId: 'p', projectName: 'p', hub: 'spike', protocol: 3, ports: ['A'], startup, watchers, handlers: [], errors: []});
async function startLive(watchers, distanceCm, startup) {
  const t = fakeTransport(); const session = createControllerSession(t);
  await session.connect(); await session.startHub(); await session.setViewMode('check');
  if (distanceCm !== undefined) session.setSensorDistance('C', distanceCm);
  await session.startProgram(liveProgram(watchers, startup));
  return {t, session};
}
const runs = (t) => t.writes.filter(l => l === 'm,A,100\n').length;

test('runtime: "when" waits quietly until the condition becomes true, then runs its actions once', async () => {
  const {t, session} = await startLive([watcher()], 50);
  await wait(80);
  assert.equal(runs(t), 0, 'пока условие неверно, действия не идут');
  session.setSensorDistance('C', 10);
  await wait(80);
  assert.equal(runs(t), 1);
  await wait(150);
  assert.equal(runs(t), 1, 'пока условие остаётся верным, действия не повторяются');
  await session.dispose();
});

test('runtime: "when" fires again after the condition has gone false and true again', async () => {
  const {t, session} = await startLive([watcher()], 10);
  await wait(80);
  assert.equal(runs(t), 1, 'условие верно с самого начала — сработало сразу');
  session.setSensorDistance('C', 50);
  await wait(80);
  session.setSensorDistance('C', 10);
  await wait(80);
  assert.equal(runs(t), 2);
  await session.dispose();
});

test('runtime: "when" reacts to a color sensor and works together with a "forever" loop in the start chain', async () => {
  const colorWatcher = watcher({condition: {sensorType: 'color', port: 'E', checks: [{kind: 'color', port: 'E', color: 'blue'}]}});
  const loop = {kind: 'loop', bodyActions: [{kind: 'run', port: 'A', speed: 200}]};
  const {t, session} = await startLive([colorWatcher], undefined, [loop]);
  session.setSensorTelemetry('E', {color: 'red'});
  await wait(80);
  assert.equal(runs(t), 0);
  session.setSensorTelemetry('E', {color: 'blue'});
  await wait(120);
  assert.equal(runs(t), 1, 'цикл «Повторять всегда» не мешает «Когда» сработать');
  await session.dispose();
});

test('runtime: "Stop" ends the watcher, so nothing runs after it', async () => {
  const {t, session} = await startLive([watcher()], 50);
  await session.stop();
  session.setSensorDistance('C', 10);
  await wait(120);
  assert.equal(runs(t), 0, 'после «Стоп» «Когда» больше не пишет команды');
  await session.dispose();
});

test('runtime: "when" also watches in trial mode without a robot and never sends commands', async () => {
  const t = fakeTransport(); const session = createControllerSession(t);
  await session.setViewMode('check');
  session.setSensorDistance('C', 50);
  await session.startProgram(liveProgram([watcher()]));
  session.setSensorDistance('C', 10);
  await wait(80);
  assert.ok(session.getState().log.some(line => line.includes('Когда')), 'в пробном режиме «Когда» сработало и записало это в журнал');
  assert.equal(runs(t), 0);
  await session.dispose();
});
