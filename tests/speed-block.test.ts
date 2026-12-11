import assert from 'node:assert/strict';
import test from 'node:test';
import {addBlock, generatePybricks, readBlocks, updateDrive, type WorkspaceBlock} from '../src/lib/workspace.ts';
import {compileControllerProgram, commandsFor, describeAction} from '../public/controller-program.js';
import {migrateControlWorkspace} from '../src/lib/control-workspace.ts';
import {createControllerSession} from '../src/lib/controller-runtime.ts';

const compile = (blocks: unknown[], extra: Record<string, unknown> = {}) =>
  compileControllerProgram({id: 'p', hub: 'spike', workspace: {blocks, ...extra}});
const tick = () => new Promise(resolve => setTimeout(resolve, 5));
const chassis = {leftPort: 'A', rightPort: 'B', leftReversed: false, rightReversed: true, speed: 360};

// Нажали кнопку: задать скорость, потом ехать. Второй «Ехать» — со своей скоростью.
const chain = (speed: Partial<WorkspaceBlock>) => [
  {id: 'b', type: 'button', x: 0, y: 0, target: {controlId: 'c', input: 'blue'}},
  {id: 's', type: 'set-speed', x: 0, y: 58, parentId: 'b', ...speed},
  {id: 'd', type: 'chassis', x: 0, y: 122, parentId: 's', modules: []},
  {id: 'o', type: 'chassis', x: 0, y: 186, parentId: 'd', modules: ['speed'], speed: 200},
] as WorkspaceBlock[];
const project = (blocks: WorkspaceBlock[]) => ({
  id: 'p', hub: 'spike',
  workspace: {
    blocks, chassis,
    controlLayout: {version: 1, areas: [{id: 'area', sheetId: 'sheet-main', title: 'Управление', x: 0, y: 0, width: 640, height: 360}],
      controls: [{id: 'c', areaId: 'area', kind: 'motor-panel', label: 'Кнопки', x: 0, y: 0, width: 180, height: 132}]},
  },
});

test('the speed block has a default, clamps saved values and is kept in the project', () => {
  const [block] = addBlock([], 's', 0, 0, 'set-speed');
  assert.deepEqual([block.amount, block.modules], [50, []]);
  const read = (b: Record<string, unknown>) => readBlocks({blocks: [{id: 'x', type: 'set-speed', x: 0, y: 0, ...b}]})[0];
  assert.equal(read({amount: 500}).amount, 100);
  assert.equal(read({amount: -4}).amount, 1);
  assert.equal(read({amount: 'abc'}).amount, 50);
  assert.equal(read({modules: ['change'], amount: -500}).amount, -100);
  assert.equal(read({modules: ['change'], amount: 0}).amount, 10);
  assert.equal(updateDrive([block], 's', {modules: ['change'], amount: -10}, 'spike')[0].amount, -10);
  const saved = {id: 'p', hub: 'spike', workspace: {sheets: [{id: 'sheet-main', blocks: [{id: 'a', type: 'set-speed', x: 0, y: 0, amount: 70}]}]}};
  const migrated = migrateControlWorkspace(saved as never);
  assert.deepEqual(readBlocks((migrated.project as never as typeof saved).workspace.sheets[0], 'spike').map(b => b.id), ['a']);
});

test('the compiler turns the block into a speed action and moves following blocks onto it', () => {
  const program = compileControllerProgram(project(chain({amount: 40})) as never);
  assert.deepEqual(program.errors, []);
  const [handler] = program.handlers;
  const [speed, ...moves] = handler.actions as Array<Record<string, unknown>>;
  assert.deepEqual(speed, {kind: 'speed', op: 'set', percent: 40, base: 36});
  assert.equal(describeAction(speed as never), 'Скорость 40%');
  // Первый «Ехать» без своего модуля подхватывает скорость, второй со своей — нет.
  assert.deepEqual(moves.map(m => m.follow), [360, 360, undefined, undefined]);
  assert.equal(program.protocol, 2);
});

test('"change" starts from the chassis speed, and anything that can pass 60% asks for protocol 3', () => {
  const plus = compileControllerProgram(project(chain({modules: ['change'], amount: 10})) as never);
  assert.deepEqual(plus.handlers[0].actions[0], {kind: 'speed', op: 'change', percent: 10, base: 36});
  assert.equal(describeAction(plus.handlers[0].actions[0]), 'Скорость +10%');
  assert.equal(plus.protocol, 3);
  assert.equal(compileControllerProgram(project(chain({amount: 61})) as never).protocol, 3);
  assert.equal(compileControllerProgram(project(chain({amount: 60})) as never).protocol, 2);
});

test('projects without the speed block keep their actions exactly as before', () => {
  const blocks = chain({amount: 40}).filter(b => b.type !== 'set-speed').map(b => (b.id === 'd' ? {...b, parentId: 'b'} : b));
  const program = compileControllerProgram(project(blocks) as never);
  assert.ok(JSON.stringify(program.handlers).indexOf('follow') < 0);
});

test('the arrow keys of the control drive with the current speed too', () => {
  const blocks = [
    {id: 'st', type: 'start', x: 0, y: 0},
    {id: 's', type: 'set-speed', x: 0, y: 58, parentId: 'st', amount: 20},
  ] as WorkspaceBlock[];
  const withArrows = {
    ...project(blocks),
    workspace: {
      blocks, chassis,
      controlLayout: {version: 1, areas: [{id: 'area', sheetId: 'sheet-main', title: 'Управление', x: 0, y: 0, width: 400, height: 300}],
        controls: [{id: 'lin', areaId: 'area', kind: 'drive-linear', label: '▲ ▼', x: 0, y: 0, width: 100, height: 100}]},
    },
  };
  const program = compileControllerProgram(withArrows as never);
  const up = program.handlers.find(h => h.target?.input === 'up' && h.event === 'pressed');
  assert.deepEqual(up?.actions.map((a: {follow?: number}) => a.follow), [360, 360]);
});

test('at run time the robot gets the current speed, repeated presses keep adding, and a new run starts fresh', async () => {
  const sent: string[] = [];
  const transport = {connect: async (fn: (line: string) => void) => { (transport as {fn?: unknown}).fn = fn; }, startHub: async () => {}, disconnect: async () => {},
    write: async (line: string) => { sent.push(line); if (line === 'h\n') ((transport as {fn?: (l: string) => void}).fn)?.('SOCER3_READY|A,B'); if (line === 'x\n') ((transport as {fn?: (l: string) => void}).fn)?.('SOCER2_STOP'); }};
  const run = (port: string, speed: number) => ({kind: 'run', port, speed, follow: 360});
  const program = {projectId: 'p', projectName: 'p', hub: 'spike', protocol: 2, ports: ['A', 'B'], errors: [],
    startup: [],
    handlers: [{target: {controlId: 'c', input: 'blue'}, button: 'blue', event: 'pressed', sourceBlockId: 'b', actions: [
      {kind: 'speed', op: 'change', percent: 10, base: 36}, run('A', 360), run('B', -360)]}]};
  const session = createControllerSession(transport as never);
  const press = () => { session.dispatch({controlId: 'c', input: 'blue'}, 'pressed'); session.dispatch({controlId: 'c', input: 'blue'}, 'released'); };
  await session.connect(); await session.startHub(); await session.setViewMode('check');
  await session.startProgram(program as never); await tick();
  press(); await tick();
  // 36 % + 10 % = 46 %: 460°/с, знак колеса сохраняется.
  assert.ok(sent.includes('m,A,460\n') && sent.includes('m,B,-460\n'), sent.join('|'));
  press(); await tick();
  assert.ok(sent.includes('m,A,560\n'), 'the second press adds another 10 %');
  assert.ok(session.getState().log.some(line => line.includes('Скорость +10% → 56%')));
  await session.startProgram(program as never); await tick();
  press(); await tick();
  assert.equal(sent.filter(line => line === 'm,A,460\n').length, 2, 'a new run starts from the chassis speed again');
  await session.dispose();
});

test('a move by distance waits as long as the new speed needs', () => {
  const blocks = [
    ...chain({amount: 40}).slice(0, 2),
    {id: 'd', type: 'chassis', x: 0, y: 122, parentId: 's', modules: ['travel'], unit: 'rotations', value: 1},
  ] as WorkspaceBlock[];
  const actions = compileControllerProgram(project(blocks) as never).handlers[0].actions as Array<Record<string, unknown>>;
  const angle = actions.find(a => a.kind === 'angle');
  const wait = actions.find(a => a.kind === 'wait');
  assert.deepEqual([wait?.degrees, wait?.follow], [360, 360]);
  assert.ok(commandsFor(angle as never, 3)[0].startsWith('a,'));
});

test('Pybricks export keeps the current speed in one variable that following blocks read', () => {
  const blocks = [
    {id: 's', type: 'set-speed', x: 0, y: 0, amount: 70},
    {id: 'm', type: 'drive', x: 0, y: 64, parentId: 's', modules: ['travel'], unit: 'rotations', value: 1, motor: 'A', direction: 'forward'},
    {id: 'u', type: 'set-speed', x: 0, y: 128, parentId: 'm', modules: ['change'], amount: -20},
    {id: 'n', type: 'drive', x: 0, y: 192, parentId: 'u', modules: ['speed', 'travel'], unit: 'rotations', value: 1, speed: 200, motor: 'B', direction: 'forward'},
  ] as WorkspaceBlock[];
  const code = generatePybricks(blocks, 'spike');
  assert.match(code, /speed_now = None/);
  assert.match(code, /def cur_speed\(base\):\n {4}return base if speed_now is None else speed_now/);
  assert.match(code, /speed_now = 700\n/);
  assert.match(code, /motor_a\.run_angle\(cur_speed\(360\), 360/);
  assert.match(code, /speed_now = max\(10, min\(1000, \(360 if speed_now is None else speed_now\) \+ \(-200\)\)\)/);
  assert.match(code, /motor_b\.run_angle\(200, 360/, 'a block with its own speed ignores the common one');
  assert.doesNotMatch(generatePybricks(blocks.filter(b => b.type !== 'set-speed').map(b => ({...b, parentId: undefined})), 'spike'), /speed_now|cur_speed/);
});
