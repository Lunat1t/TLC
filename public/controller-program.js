import {
  CONTROLLER_BUTTONS,
  BUTTON_LABELS,
  BUTTON_KEYS,
  DEFAULT_SPEED,
  DRIVE_PORTS,
  SENSOR_PORTS,
  DEFAULT_SENSOR_DISTANCE,
  DEFAULT_SENSOR_LIGHT,
  DEFAULT_DRIVE_SETTINGS,
  DIRECTION_INPUTS,
  CONTROL_KIND_INPUTS,
  WHEEL_DIRECTIONS,
  isDriveSettings,
  isPairedBlock,
  normalizeChassisSettings,
  resolveProjectChassis,
  getStopPorts,
  compileSensorBlock,
  expandActionBlock,
  VARIABLE_OP_LABELS,
  cleanVariableName,
  cleanVariableValue,
  cleanWaitSeconds,
  cleanSpeedPercent,
  cleanSpeedStep,
  isConditionType,
  variableCondition,
} from './block-registry.js';
import { DEFAULT_LOOP_TIMES, MAX_LOOP_TIMES } from './block-modules.js';
import { DEFAULT_SOUND_ID, DEFAULT_SOUND_VOLUME, findSoundPreset } from './sound-presets.js';

export {
  CONTROLLER_BUTTONS,
  BUTTON_LABELS,
  BUTTON_KEYS,
  DRIVE_PORTS,
  DEFAULT_DRIVE_SETTINGS,
  isDriveSettings,
  isPairedBlock,
  resolveProjectChassis,
  getStopPorts,
};

function compileDriveControls(layout, result, usedPorts, projectChassis, directWorkspaceChassis, followSpeed = false) {
  if (!Array.isArray(layout?.controls)) return 2;
  const areas = Array.isArray(layout.areas) ? layout.areas : [];
  let maxProtocol = 2;
  for (const control of layout.controls) {
    const inputs = Object.hasOwn(DIRECTION_INPUTS, control?.kind) ? DIRECTION_INPUTS[control.kind] : null;
    if (!inputs || typeof control.id !== 'string' || !control.id) continue;
    const area = typeof control.areaId === 'string' && control.areaId && areas.find(candidate => candidate?.id === control.areaId);
    const settings = directWorkspaceChassis
      ? directWorkspaceChassis
      : area?.drive !== undefined
        ? area.drive
        : projectChassis?.configured
          ? projectChassis.settings
          : DEFAULT_DRIVE_SETTINGS;
    if (!area || !isDriveSettings(settings)) {
      for (const input of inputs) {
        result.errors.push({
          target: { controlId: control.id, input }, scope: 'handler', severity: 'error',
          code: 'invalid-drive-settings', message: 'Выберите разные порты шасси',
        });
      }
      continue;
    }

    const { leftPort, rightPort, leftReversed, rightReversed } = settings;
    const speed = Number.isFinite(settings.speed) ? Math.max(1, Math.min(1000, Math.round(settings.speed))) : DEFAULT_SPEED;
    if (speed > 600) maxProtocol = 3;
    for (const input of inputs) {
      // Explicit event blocks replace automatic driving for this arrow.
      if (result.handlers.some(handler => handler.target?.controlId === control.id && handler.target.input === input && !handler.driveAreaId)) continue;
      usedPorts.add(leftPort);
      usedPorts.add(rightPort);
      const [left, right] = WHEEL_DIRECTIONS[input];
      const base = { target: { controlId: control.id, input }, button: input, sourceBlockId: control.id, driveAreaId: area.id };
      result.handlers.push({
        ...base, event: 'pressed', actions: [
          { kind: 'run', port: leftPort, speed: left * speed * (leftReversed ? -1 : 1), ...(followSpeed ? { follow: speed } : {}) },
          { kind: 'run', port: rightPort, speed: right * speed * (rightReversed ? -1 : 1), ...(followSpeed ? { follow: speed } : {}) },
        ],
      }, {
        ...base, event: 'released', actions: [
          { kind: 'stop', port: leftPort },
          { kind: 'stop', port: rightPort },
        ],
      });
    }
  }
  return maxProtocol;
}

function describeVariable(c) {
  return `${c.variable} ${VARIABLE_OP_LABELS[c.op]} ${c.value}`;
}

function describeChecksOrDistance(condition) {
  const c = condition || {};
  if (c.variable) return describeVariable(c);
  if (Array.isArray(c.checks) && c.checks.length > 0) return `${c.port || 'IMU'}: ${describeChecks(c.checks)}`;
  return `${c.port || 'C'} ${c.op === 'gt' ? '>' : '<'} ${c.cm ?? 20} см`;
}

function describeChecks(checks) {
  return checks.map(c => {
    const op = c.op === 'gt' ? '>' : '<';
    switch (c.kind) {
      case 'color': return `цвет=${c.color}`;
      case 'reflection': return `отраж. ${op} ${c.value}%`;
      case 'pressed': return c.pressed ? 'нажат' : 'отпущен';
      case 'force': return `сила ${op} ${c.value} Н`;
      case 'heading': return `курс ${op} ${c.value}°`;
      case 'tilt': return `${c.axis === 'roll' ? 'крен' : 'тангаж'} ${op} ${c.value}°`;
      default: return '';
    }
  }).filter(Boolean).join(' и ');
}

export function describeAction(action) {
  if (!action || typeof action !== 'object') return '';
  switch (action.kind) {
    case 'run': {
      const dir = action.speed >= 0 ? 'вперёд' : 'назад';
      return `Мотор ${action.port} ${dir} ${Math.abs(action.speed)}°/с`;
    }
    case 'dc': {
      return `Мотор ${action.port} мощность ${action.power}%`;
    }
    case 'angle': {
      const dir = action.speed >= 0 ? 'вперёд' : 'назад';
      return `Мотор ${action.port} ${action.degrees}° ${dir} (${Math.abs(action.speed)}°/с)`;
    }
    case 'time': {
      const dir = action.speed >= 0 ? 'вперёд' : 'назад';
      const sec = (action.ms / 1000).toFixed(action.ms % 1000 === 0 ? 0 : 1);
      return `Мотор ${action.port} ${sec} сек ${dir} (${Math.abs(action.speed)}°/с)`;
    }
    case 'dcTime': {
      const sec = (action.ms / 1000).toFixed(action.ms % 1000 === 0 ? 0 : 1);
      return `Мотор ${action.port} мощность ${action.power}% ${sec} сек`;
    }
    case 'stop': {
      return `Стоп мотора ${action.port}`;
    }
    case 'stopAll': {
      return 'Стоп всех моторов';
    }
    case 'wait': {
      return `Пауза ${action.ms} мс`;
    }
    case 'waitSensor': {
      if (Array.isArray(action.checks) && action.checks.length > 0) {
        return `Датчик ${action.port}: ждать (${describeChecks(action.checks)})`;
      }
      return `Датчик ${action.port}: ждать ${action.op === 'gt' ? '>' : '<'} ${action.cm} см`;
    }
    case 'sensorLights': {
      return `Подсветка ${action.port}: ${action.brightness < 0 ? 'выкл' : `${action.brightness}%`}`;
    }
    case 'imuReset': {
      return 'Сброс гироскопа 0°';
    }
    case 'pause':
      return `Ждать ${action.ms / 1000} сек`;
    case 'var':
      return action.op === 'change'
        ? `Изменить ${action.name} на ${action.value}`
        : `Задать ${action.name} = ${action.value}`;
    case 'speed':
      return action.op === 'change'
        ? `Скорость ${action.percent > 0 ? '+' : ''}${action.percent}%`
        : `Скорость ${action.percent}%`;
    case 'waitVar':
      return `Ждать, пока ${describeVariable(action.condition)}`;
    case 'sound': {
      const name = (findSoundPreset(action.soundId) || findSoundPreset(DEFAULT_SOUND_ID)).name;
      const times = action.times > 1 ? ` ×${action.times}` : '';
      return `Звук «${name}»${times}${action.wait ? ' до конца' : ''}`;
    }
    case 'loop': {
      const what = action.condition
        ? `пока ${describeChecksOrDistance(action.condition)}`
        : action.times !== undefined ? `×${action.times}` : 'всегда';
      return `Повторять ${what}`;
    }
    case 'when':
      return `Когда ${describeChecksOrDistance(action.condition)}`;
    case 'branch': {
      const c = action.condition || {};
      if (c.variable) return `Если ${describeVariable(c)}`;
      if (Array.isArray(c.checks) && c.checks.length > 0) {
        return `Если ${c.port || 'IMU'}: ${describeChecks(c.checks)}`;
      }
      return `Если ${c.port || 'C'} ${c.op === 'gt' ? '>' : '<'} ${c.cm ?? 20} см`;
    }
    default:
      return '';
  }
}

export function commandsFor(action, protocol = 3) {
  if (!action || typeof action !== 'object') return [];
  switch (action.kind) {
    case 'run':
      return [`m,${action.port},${action.speed}\n`];
    case 'stop':
      return [`m,${action.port},0\n`];
    case 'stopAll':
      return DRIVE_PORTS.map(port => `m,${port},0\n`);
    case 'dc':
      if (protocol < 3) throw new Error('Мощность мотора требует прошивку протокола v3');
      return [`d,${action.port},${action.power}\n`];
    case 'angle':
      if (protocol < 3) throw new Error('Точные обороты требуют прошивку протокола v3');
      return [`a,${action.port},${action.speed},${action.degrees}\n`];
    case 'time':
      if (protocol < 3) throw new Error('Движение по времени требует прошивку протокола v3');
      return [`t,${action.port},${action.speed},${action.ms}\n`];
    case 'dcTime':
      if (protocol < 3) throw new Error('Мощность по времени требует прошивку протокола v3');
      return [`d,${action.port},${action.power}\n`];
    case 'sensorLights':
      return [`u,${action.port},${action.brightness}\n`];
    case 'imuReset':
      return ['g,IMU,r\n'];
    case 'waitSensor':
    case 'branch':
    case 'wait':
      return [];
    default:
      return [];
  }
}

export function controllerHandler(program, button, event) {
  return program?.handlers?.find(handler => (typeof button === 'object' ? handler.target?.controlId === button.controlId && handler.target?.input === button.input : handler.button === button) && handler.event === event) || null;
}

function walkActions(actions, visit) {
  if (!Array.isArray(actions)) return;
  for (const action of actions) {
    if (!action || typeof action !== 'object') continue;
    visit(action);
    if (action.kind === 'branch') {
      walkActions(action.thenActions, visit);
      walkActions(action.elseActions, visit);
    }
    if (action.kind === 'loop') {
      walkActions(action.bodyActions, visit);
    }
    if (action.kind === 'when') {
      walkActions(action.setupActions, visit);
      walkActions(action.actions, visit);
    }
  }
}

function countActions(actions) {
  let total = 0;
  walkActions(actions, () => { total += 1; });
  return total;
}

export function controllerRuntimeErrors(program, protocol, availablePorts, availableSensors, availableSensorTypes) {
  if (!program || !protocol) return [];
  const ports = availablePorts instanceof Set ? availablePorts : new Set(availablePorts || []);
  const hasKnownSensors = availableSensors !== undefined && availableSensors !== null;
  const sensors = availableSensors instanceof Set ? availableSensors : new Set(availableSensors || []);
  const sensorTypesMap = availableSensorTypes && typeof availableSensorTypes === 'object' ? availableSensorTypes : null;
  const errors = [];
  for (const handler of program.handlers || []) {
    const motorPorts = new Set();
    const sensorPorts = new Set();
    const requiredTypes = new Map();
    let usesImu = false;
    let needsV3 = false;
    walkActions(handler.actions, action => {
      if (['run', 'dc', 'angle', 'time', 'dcTime', 'stop'].includes(action.kind) && action.port) {
        motorPorts.add(action.port);
      }
      if (action.kind === 'imuReset') {
        usesImu = true;
      }
      if (action.kind === 'waitSensor' || action.kind === 'sensorLights') {
        if (action.port === 'IMU' || action.sensorType === 'imu') {
          usesImu = true;
        } else if (action.port) {
          sensorPorts.add(action.port);
          if (action.sensorType) requiredTypes.set(action.port, action.sensorType);
        }
      }
      if ((action.kind === 'branch' || action.kind === 'loop' || action.kind === 'when') && action.condition) {
        if (action.condition.port === 'IMU' || action.condition.sensorType === 'imu') {
          usesImu = true;
        } else if (action.condition.port) {
          sensorPorts.add(action.condition.port);
          if (action.condition.sensorType) requiredTypes.set(action.condition.port, action.condition.sensorType);
        }
      }
      if (
        ['dc', 'angle', 'time', 'dcTime'].includes(action.kind) ||
        (action.kind === 'run' && Math.abs(action.speed) > 600)
      ) {
        needsV3 = true;
      }
    });
    const missing = [...motorPorts].filter(port => !ports.has(port));
    if (missing.length) {
      errors.push({
        button: handler.button, target: handler.target, scope: 'handler', severity: 'error', blockId: handler.sourceBlockId,
        code: 'missing-port', message: `Подключите мотор ${missing.join(', ')}`,
      });
    }
    if (hasKnownSensors) {
      const missingSensors = [...sensorPorts].filter(port => !sensors.has(port));
      if (missingSensors.length) {
        errors.push({
          button: handler.button, target: handler.target, scope: 'handler', severity: 'error', blockId: handler.sourceBlockId,
          code: 'missing-sensor-port', message: `Подключите датчик ${missingSensors.join(', ')}`,
        });
      }
      if (sensorTypesMap) {
        for (const [port, expectedType] of requiredTypes.entries()) {
          const actualType = sensorTypesMap[port];
          if (actualType && actualType !== expectedType) {
            errors.push({
              button: handler.button, target: handler.target, scope: 'handler', severity: 'error', blockId: handler.sourceBlockId,
              code: 'wrong-sensor-type', message: `Порт ${port}: подключён другой датчик`,
            });
          }
        }
        if (usesImu && !sensorTypesMap.IMU) {
          errors.push({
            button: handler.button, target: handler.target, scope: 'handler', severity: 'error', blockId: handler.sourceBlockId,
            code: 'missing-imu', message: 'Гироскоп хаба недоступен',
          });
        }
      }
    }
    if (protocol < 3 && needsV3) {
      errors.push({
        button: handler.button, target: handler.target, scope: 'handler', severity: 'error', blockId: handler.sourceBlockId,
        code: 'protocol-upgrade', message: 'Переподключите робота для обновления хаба',
      });
    }
  }
  return errors;
}

function extractBlocks(project) {
  if (!project || typeof project !== 'object') return [];
  const ws = project.workspace;
  if (!ws || typeof ws !== 'object') return [];
  if (Array.isArray(ws.sheets) && ws.sheets.length > 0) {
    return ws.sheets.flatMap(s => (s && Array.isArray(s.blocks) ? s.blocks : []));
  }
  if (Array.isArray(ws.blocks)) {
    return ws.blocks;
  }
  return [];
}

function buildKnownControls(project, blocks) {
  const layoutControls = Array.isArray(project?.workspace?.controlLayout?.controls)
    ? project.workspace.controlLayout.controls
    : [];
  const areas = Array.isArray(project?.workspace?.controlLayout?.areas)
    ? project.workspace.controlLayout.areas
    : [];
  const knownIds = new Set(layoutControls.map(c => c?.id).filter(Boolean));
  const merged = [...layoutControls];
  for (const block of blocks) {
    if (block?.type !== 'motor-buttons' || !block.controlAreaId || knownIds.has(block.id)) continue;
    if (!areas.some(area => area?.id === block.controlAreaId)) continue;
    const hidden = Array.isArray(block.hiddenControlButtons) ? block.hiddenControlButtons : [];
    const mods = Array.isArray(block.controlModules) ? block.controlModules : [];
    const inputs = ['blue', ...mods].filter(color => !hidden.includes(color));
    merged.push({
      id: block.id,
      areaId: block.controlAreaId,
      kind: 'motor-panel',
      label: 'Панель моторов',
      inputs,
    });
    knownIds.add(block.id);
  }
  return merged;
}

function compileSound(block) {
  const modules = Array.isArray(block.modules) ? block.modules : [];
  const volume = Number(block.volume);
  return {
    kind: 'sound',
    soundId: findSoundPreset(block.soundId) ? block.soundId : DEFAULT_SOUND_ID,
    // Без модуля поле блока не действует: звук играет с обычной громкостью один раз.
    volume: modules.includes('volume') && Number.isFinite(volume)
      ? Math.max(0, Math.min(100, Math.round(volume)))
      : DEFAULT_SOUND_VOLUME,
    times: modules.includes('times')
      ? Math.max(1, Math.min(MAX_LOOP_TIMES, Math.round(Number(block.times) || DEFAULT_LOOP_TIMES)))
      : 1,
    wait: modules.includes('wait'),
  };
}

function eventsConflict(a, b) {
  return a === b || a === 'hold' || b === 'hold';
}

export function compileControllerProgram(project) {
  const result = {
    projectId: project?.id ? String(project.id) : '',
    projectName: project?.name ? String(project.name) : 'Без названия',
    hub: 'spike',
    protocol: 2,
    ports: [],
    sensorPorts: [],
    handlers: [],
    startup: [],
    // «Когда»: каждый наблюдатель запускает свои действия, когда условие становится верным.
    watchers: [],
    errors: [],
  };

  if (!project || typeof project !== 'object') {
    result.errors.push({ code: 'invalid-project', message: 'Неверный файл проекта' });
    return result;
  }

  const hub = String(project.hub || 'spike');
  result.hub = hub;
  if (hub !== 'spike' && hub !== 'ev3') {
    result.errors.push({ code: 'unsupported-hub', message: 'Пульт поддерживает SPIKE Prime и EV3' });
    return result;
  }

  const rawBlocks = extractBlocks(project);
  const blocks = rawBlocks.filter(b => b && typeof b === 'object' && typeof b.id === 'string');
  const chassis = resolveProjectChassis(project);
  // Скорость запоминается в действиях только там, где есть блок «Скорость»: остальные проекты не меняются.
  const followSpeed = blocks.some(b => b.type === 'set-speed');
  const controls = buildKnownControls(project, blocks);

  const buttonRoots = blocks.filter(b => b.type === 'button' && !b.parentId);
  const startRoots = blocks.filter(b => b.type === 'start' && !b.parentId);
  const whenRoots = blocks.filter(b => b.type === 'when' && !b.parentId);
  if (startRoots.length > 1) result.errors.push({ code: 'multiple-start', scope: 'startup', message: 'Оставьте одну шапку запуска' });

  const seenHandlers = new Map();
  const allUsedPorts = new Set();
  const allUsedSensorPorts = new Set();
  let maxProtocol = 2;

  for (const root of [...buttonRoots, ...(startRoots.length === 1 ? startRoots : []), ...whenRoots]) {
    const isStart = root.type === 'start';
    const isWhen = root.type === 'when';
    const target = root.target && typeof root.target.controlId === 'string' && typeof root.target.input === 'string' ? root.target : null;
    const btn = target?.input || (CONTROLLER_BUTTONS.includes(root.button) ? root.button : 'up');
    const errorStart = result.errors.length;
    if (!isStart && !isWhen && !target && project.workspace?.controlLayout) {
      result.errors.push({ button: btn, blockId: root.id, code: 'missing-control', message: 'Выберите пульт и кнопку' });
    }
    if (target) {
      const control = controls.find(c => c.id === target.controlId);
      if (!control) {
        result.errors.push({ blockId: root.id, target, code: 'missing-control', message: 'Выберите пульт' });
      } else if (!CONTROL_KIND_INPUTS[control.kind]?.includes(target.input) || (Array.isArray(control.inputs) && !control.inputs.includes(target.input))) {
        result.errors.push({ blockId: root.id, target, code: 'invalid-input', message: 'Кнопка недоступна' });
      }
    }
    const ev = root.event === 'hold' ? 'hold' : root.event === 'released' ? 'released' : 'pressed';
    const inputKey = `${target?.controlId || 'legacy'}:${btn}`;

    if (!isStart && !isWhen) {
      const previous = seenHandlers.get(inputKey) || [];
      const conflicting = previous.filter(entry => eventsConflict(entry.event, ev));
      if (conflicting.length > 0) {
        const label = BUTTON_LABELS[btn] || btn;
        for (const prev of conflicting) {
          if (!result.errors.some(error => error.code === 'duplicate-handler' && error.blockId === prev.blockId)) {
            result.errors.push({
              button: btn,
              blockId: prev.blockId,
              code: 'duplicate-handler',
              message: `Дубль ${label}`,
            });
          }
        }
        result.errors.push({
          button: btn,
          blockId: root.id,
          code: 'duplicate-handler',
          message: `Дубль ${label}`,
        });
      }
      seenHandlers.set(inputKey, [...previous, { event: ev, blockId: root.id }]);
    }

    const visited = new Set([root.id]);
    // Условие «Когда» — датчик или переменная в овале. Подготовка датчика (подсветка) идёт один раз до наблюдения.
    const setupActions = [];
    const resolveWhenCondition = () => {
      const condBlock = blocks.find(b => b.parentId === root.id && b.branch === 'condition');
      if (!condBlock || !isConditionType(condBlock.type)) {
        result.errors.push({ button: btn, blockId: root.id, code: 'missing-sensor', message: 'Вставьте датчик или переменную' });
        return null;
      }
      visited.add(condBlock.id);
      if (condBlock.type === 'var-check') return variableCondition(condBlock);
      const compiled = compileSensorBlock(condBlock, { hub, button: btn, inCondition: true });
      result.errors.push(...compiled.errors);
      for (const port of compiled.usedSensorPorts) allUsedSensorPorts.add(port);
      if (!compiled.condition) return null;
      setupActions.push(...compiled.preActions);
      return compiled.condition;
    };
    const whenCondition = isWhen ? resolveWhenCondition() : null;
    const compileChain = (startParentId, startBranch, depth = 0) => {
      const out = [];
      if (depth > 16) return out;
      let currId = startParentId;
      let nextBranch = startBranch;
      while (true) {
        const child = blocks.find(b => b.parentId === currId && (nextBranch ? b.branch === nextBranch : !b.branch));
        nextBranch = undefined;
        if (!child || visited.has(child.id)) break;
        visited.add(child.id);
        currId = child.id;

        if (['start', 'when', 'button'].includes(child.type)) {
          result.errors.push({
            button: btn,
            blockId: child.id,
            code: isStart || isWhen ? 'unsupported-block' : 'bad-child',
            message: 'Блок здесь не работает',
          });
          continue;
        }

        if (child.type === 'if') {
          const condBlock = blocks.find(b => b.parentId === child.id && b.branch === 'condition');
          let condition = null;
          if (!condBlock || !isConditionType(condBlock.type)) {
            result.errors.push({
              button: btn,
              blockId: child.id,
              code: 'missing-sensor',
              message: 'Вставьте датчик или переменную',
            });
          } else if (condBlock.type === 'var-check') {
            visited.add(condBlock.id);
            condition = variableCondition(condBlock);
          } else {
            visited.add(condBlock.id);
            const compiled = compileSensorBlock(condBlock, { hub, button: btn, inCondition: true });
            result.errors.push(...compiled.errors);
            for (const port of compiled.usedSensorPorts) allUsedSensorPorts.add(port);
            if (compiled.condition) {
              out.push(...compiled.preActions);
              condition = compiled.condition;
            }
          }
          const thenActions = compileChain(child.id, 'body', depth + 1);
          const elseActions = compileChain(child.id, 'else', depth + 1);
          if (condition) {
            out.push({ kind: 'branch', condition, thenActions, elseActions });
          }
          continue;
        }

        if (child.type === 'loop') {
          const modules = Array.isArray(child.modules) ? child.modules : [];
          let condition = null;
          if (modules.includes('while')) {
            const condBlock = blocks.find(b => b.parentId === child.id && b.branch === 'condition');
            if (!condBlock || !isConditionType(condBlock.type)) {
              result.errors.push({
                button: btn,
                blockId: child.id,
                code: 'missing-sensor',
                message: 'Вставьте датчик или переменную',
              });
            } else if (condBlock.type === 'var-check') {
              visited.add(condBlock.id);
              condition = variableCondition(condBlock);
            } else {
              visited.add(condBlock.id);
              const compiled = compileSensorBlock(condBlock, { hub, button: btn, inCondition: true });
              result.errors.push(...compiled.errors);
              for (const port of compiled.usedSensorPorts) allUsedSensorPorts.add(port);
              if (compiled.condition) {
                out.push(...compiled.preActions);
                condition = compiled.condition;
              }
            }
          }
          const bodyActions = compileChain(child.id, 'body', depth + 1);
          const times = modules.includes('times')
            ? Math.max(1, Math.min(MAX_LOOP_TIMES, Math.round(Number(child.times) || DEFAULT_LOOP_TIMES)))
            : undefined;
          if (!modules.includes('while') || condition) {
            out.push({
              kind: 'loop',
              ...(times !== undefined ? { times } : {}),
              ...(condition ? { condition } : {}),
              bodyActions,
            });
          }
          continue;
        }

        if (child.type === 'wait') {
          out.push({ kind: 'pause', ms: Math.round(cleanWaitSeconds(child.seconds) * 1000) });
          continue;
        }

        if (child.type === 'var-set') {
          out.push({
            kind: 'var',
            name: cleanVariableName(child.variable),
            op: Array.isArray(child.modules) && child.modules.includes('change') ? 'change' : 'set',
            value: cleanVariableValue(child.amount),
          });
          continue;
        }

        if (child.type === 'set-speed') {
          const change = Array.isArray(child.modules) && child.modules.includes('change');
          const percent = change ? cleanSpeedStep(child.amount) : cleanSpeedPercent(child.amount);
          const baseSpeed = chassis?.configured && Number.isFinite(chassis.settings?.speed) ? chassis.settings.speed : DEFAULT_SPEED;
          out.push({
            kind: 'speed',
            op: change ? 'change' : 'set',
            percent,
            // С чего начинается «Прибавить», пока скорость ещё не задана: скорость шасси.
            base: Math.max(1, Math.min(100, Math.round(baseSpeed / 10))),
          });
          // Выше 600°/с хаб понимает только протокол v3.
          if (change || percent > 60) maxProtocol = 3;
          continue;
        }

        if (child.type === 'var-check') {
          out.push({ kind: 'waitVar', condition: variableCondition(child) });
          continue;
        }

        if (child.type === 'sound') {
          out.push(compileSound(child));
          continue;
        }

        if (['stop', 'drive', 'pair', 'chassis', 'sensor'].includes(child.type)) {
          const expanded = expandActionBlock(child, { hub, button: btn, chassis, followSpeed });
          result.errors.push(...expanded.errors);
          out.push(...expanded.actions);
          for (const port of expanded.usedPorts) allUsedPorts.add(port);
          for (const port of expanded.usedSensorPorts || []) allUsedSensorPorts.add(port);
          if (expanded.maxProtocol > maxProtocol) maxProtocol = expanded.maxProtocol;
          continue;
        }

        result.errors.push({ button: btn, blockId: child.id, code: 'unsupported-block', message: 'Блок не поддерживается' });
      }
      return out;
    };

    const actions = compileChain(root.id, undefined, 0);

    if (countActions(actions) > 50) {
      result.errors.push({
        button: btn,
        blockId: root.id,
        code: 'too-many-actions',
        message: 'Максимум 50 действий',
      });
    }

    for (const error of result.errors.slice(errorStart)) {
      error.target = target || undefined;
      error.scope = isStart || isWhen ? 'startup' : 'handler';
      error.severity = error.severity || 'error';
    }
    if (!isStart && target && actions.length === 0 && result.errors.length === errorStart) {
      result.errors.push({ target, blockId: root.id, code: 'empty-handler', scope: 'handler', severity: 'warning', message: 'Добавьте действия под событием кнопки' });
    }
    if (isStart) { result.startup = actions; continue; }
    if (isWhen) {
      if (!whenCondition) continue;
      if (actions.length === 0 && result.errors.length === errorStart) {
        result.errors.push({ blockId: root.id, code: 'empty-handler', scope: 'startup', severity: 'warning', message: 'Добавьте действия под «Когда»' });
      }
      result.watchers.push({ kind: 'when', sourceBlockId: root.id, condition: whenCondition, setupActions, actions });
      continue;
    }
    result.handlers.push({
      ...(target ? { target } : {}),
      button: btn,
      event: ev,
      sourceBlockId: root.id,
      actions,
    });
  }

  const directWorkspaceChassis = normalizeChassisSettings(project.workspace?.chassis);
  const driveProtocol = compileDriveControls(project.workspace?.controlLayout, result, allUsedPorts, chassis, directWorkspaceChassis, followSpeed);
  if (driveProtocol > maxProtocol) maxProtocol = driveProtocol;
  result.protocol = maxProtocol;
  result.ports = Array.from(allUsedPorts).sort();
  result.sensorPorts = Array.from(allUsedSensorPorts).sort();
  return result;
}
