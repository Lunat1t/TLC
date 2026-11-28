import assert from 'node:assert/strict';
import test from 'node:test';
import {acceptsBranch, addBlock, generatePybricks, readBlocks, snapTargetInfo, conditionSlotX, updateDrive, type WorkspaceBlock} from '../src/lib/workspace.ts';
import {compileControllerProgram, describeAction} from '../public/controller-program.js';
import {createControllerSession} from '../src/lib/controller-runtime.ts';

const idle = {connect: async () => {}, startHub: async () => {}, write: async () => {}, disconnect: async () => {}};
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const compile = (blocks: unknown[]) => compileControllerProgram({id: 'p', hub: 'spike', workspace: {blocks}});

// Повторять пока n < 3: ждать 0,1 с, прибавить 1. Потом «Если n = 3» задать done = 1.
const counter = [
  {id: 's', type: 'start', x: 0, y: 0},
  {id: 'l', type: 'loop', x: 0, y: 58, parentId: 's', modules: ['while']},
  {id: 'c', type: 'var-check', x: 0, y: 0, parentId: 'l', branch: 'condition', variable: 'n', compare: 'lt', amount: 3},
  {id: 'w', type: 'wait', x: 28, y: 112, parentId: 'l', branch: 'body', seconds: 0.1},
  {id: 'a', type: 'var-set', x: 28, y: 172, parentId: 'w', modules: ['change'], variable: 'n', amount: 1},
  {id: 'i', type: 'if', x: 0, y: 300, parentId: 'l'},
  {id: 'q', type: 'var-check', x: 0, y: 0, parentId: 'i', branch: 'condition', variable: 'n', compare: 'eq', amount: 3},
  {id: 'd', type: 'var-set', x: 28, y: 354, parentId: 'i', branch: 'body', variable: 'done', amount: 1},
] as WorkspaceBlock[];

test('new wait and variable blocks have sane defaults and survive bad saved values', () => {
  assert.equal(addBlock([], 'w', 0, 0, 'wait')[0].seconds, 1);
  const [set] = addBlock([], 'v', 0, 0, 'var-set');
  assert.deepEqual([set.variable, set.amount, set.modules], ['счёт', 0, []]);
  const read = (block: Record<string, unknown>) => readBlocks({blocks: [{id: 'x', x: 0, y: 0, ...block}]})[0];
  assert.equal(read({type: 'wait', seconds: -5}).seconds, 1);
  assert.equal(read({type: 'wait', seconds: 9999}).seconds, 600);
  assert.equal(read({type: 'var-set', variable: '   ', amount: 'abc'}).variable, 'счёт');
  assert.equal(read({type: 'var-set', amount: 0.30000000000000004}).amount, 0.3);
  assert.equal(read({type: 'var-check', compare: '!='}).compare, 'gt');
  assert.equal(updateDrive([set], 'v', {variable: 'очки', amount: -2}, 'spike')[0].amount, -2);
});

test('a variable comparison fits the oval of If and While', () => {
  assert.ok(acceptsBranch({type: 'if'}, 'condition', 'var-check'));
  assert.ok(acceptsBranch({type: 'loop', modules: ['while']}, 'condition', 'var-check'));
  assert.ok(!acceptsBranch({type: 'if'}, 'condition', 'var-set'));
  const blocks = readBlocks({blocks: [{id: 'i', type: 'if', x: 100, y: 100}, {id: 'c', type: 'var-check', x: 500, y: 500}]});
  assert.deepEqual(snapTargetInfo(blocks, 'c', 100 + conditionSlotX('if'), 111), {id: 'i', branch: 'condition'});
  assert.equal(readBlocks({blocks: counter}).filter(b => b.branch === 'condition').length, 2);
});

test('the compiler turns the blocks into pause, variable and condition actions', () => {
  const program = compile(counter);
  assert.deepEqual(program.errors, []);
  const [loop, branch] = program.startup;
  assert.deepEqual(loop.condition, {variable: 'n', op: 'lt', value: 3});
  assert.deepEqual(loop.bodyActions, [{kind: 'pause', ms: 100}, {kind: 'var', name: 'n', op: 'change', value: 1}]);
  assert.equal(describeAction(branch), 'Если n = 3');
  const alone = compile([counter[0], {...counter[2], parentId: 's', branch: undefined}]);
  assert.deepEqual(alone.startup, [{kind: 'waitVar', condition: {variable: 'n', op: 'lt', value: 3}}]);
});

test('trial mode really waits, counts and takes the matching branch; a new run starts from zero', async () => {
  const session = createControllerSession(idle as never);
  await session.setViewMode('check');
  await session.startProgram(compile(counter) as never);
  await pause(50);
  assert.equal(session.getState().variables.n, undefined, 'the first pause is still running');
  await pause(600);
  assert.deepEqual(session.getState().variables, {n: 3, done: 1});
  await session.startProgram(compile(counter) as never);
  assert.deepEqual(session.getState().variables, {});
  await session.stop();
});

test('waiting for a variable ends when another chain changes it', async () => {
  const session = createControllerSession(idle as never);
  await session.setViewMode('check');
  await session.startProgram({...compile([counter[0]]), startup: [
    {kind: 'waitVar', condition: {variable: 'go', op: 'gt', value: 0}},
    {kind: 'var', name: 'done', op: 'set', value: 1},
  ], handlers: [{target: {controlId: 'p', input: 'up'}, button: 'up', event: 'pressed', sourceBlockId: 'b', actions: [{kind: 'var', name: 'go', op: 'change', value: 1}]}]} as never);
  await pause(30);
  assert.equal(session.getState().variables.done, undefined);
  session.dispatch({controlId: 'p', input: 'up'}, 'pressed');
  await pause(150);
  assert.deepEqual(session.getState().variables, {go: 1, done: 1});
  await session.stop();
});

test('Pybricks export declares variables, waits and compares them', () => {
  const code = generatePybricks(counter, 'spike');
  assert.match(code, /var_1 = 0 {2}# n\nvar_2 = 0 {2}# done/);
  assert.match(code, /while var_1 < 3:\n {4}wait\(100\)\n {4}var_1 = round\(var_1 \+ 1, 2\)/);
  assert.match(code, /if var_1 == 3:\n {4}var_2 = 1/);
  assert.doesNotMatch(code, /Motor\(Port/);
});
