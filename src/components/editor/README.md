# Компоненты редактора роботов

## Overview

Компоненты редактируют блоки и область пульта. Хук сессии подключает редактор к клиентской среде выполнения контроллера.

## Interface

- `ControllerButtonBlock` задаёт кнопку и событие `pressed` или `released`. `ControllerStopBlock` задаёт порт мотора для остановки. Оба принимают блок и передают изменения через `onChange`. [controller-blocks.tsx](./controller-blocks.tsx)
- `ModuleBar` рисует «таблетки» включённых модулей блока и меню «+». Один компонент обслуживает блоки «Мотор» и «Шасси»; набор модулей и правила берёт из реестра `@/lib/block-modules`. `ModuleCapsuleIconPopover` и `usePopoverDismiss` из того же файла используют и другие блоки. [module-bar.tsx](./module-bar.tsx)
- `LoopBlock` рисует блок «Повторять»: шапку с подписью по модулям, `ModuleBar` и овал для датчика, левую стенку тела и нижнюю планку. `ConditionSlot` рисует этот овал и для «Если». [loop-block.tsx](./loop-block.tsx) · [condition-slot.tsx](./condition-slot.tsx)
- `WhenBlock` рисует блок «Когда»: шапку события с овалом для датчика или переменной. Овал — тот же `ConditionSlot`, что у «Если»; действия идут цепочкой под блоком. [when-block.tsx](./when-block.tsx)
- `SoundBlock` рисует блок «Звук»: кнопку выбора звука, подпись «до конца» и `ModuleBar`. Выбор открывает `SoundLibraryDialog` из `../sound`; прослушивание идёт через `onPreview` на подключённом роботе. [sound-block.tsx](./sound-block.tsx)
- `WaitBlock`, `VariableSetBlock` и `VariableCheckBlock` рисуют «Ждать» и блоки переменных. `VariableCheckBlock` встаёт в овал условия, а в цепочке означает «Ждать, пока». Во время запуска блоки показывают текущее значение. [variable-blocks.tsx](./variable-blocks.tsx)
- `ControlAreaView` отображает и редактирует область пульта и её элементы. При работе пульта передаёт события через `onInput` и `onCancel`. [control-area.tsx](./control-area.tsx)
- `HubPortsPanel` показывает порты хаба A–F: мотор, тип датчика или «Пусто». Данные берёт из состояния сессии через `describeHubPorts` (`@/lib/hub-ports`). Пока хаб не на связи, порты помечены «—», а не «Пусто». Панель стоит в меню робота и в настройках шасси. [hub-ports.tsx](./hub-ports.tsx)
- `useRobotSession` возвращает наблюдаемое состояние `state` и ссылку `ref` на сессию контроллера. [robot-session.tsx](./robot-session.tsx)
- `RunPromptDialog`, `ChassisDialog`, `PanelErrorDialog`, `CodeDialog` и `LandscapeOverlay` — диалоги редактора: запуск без робота, настройки шасси, недоступная кнопка, код Pybricks и просьба повернуть экран. Только разметка: состояние и сохранение остаются в `src/app/editor/page.tsx`. [editor-dialogs.tsx](./editor-dialogs.tsx)
- `CanvasBlock` рисует один блок на доске: оформление, порты, модули, кнопки и магнит при перетаскивании. Состояние и действия редактора берёт из `EditorCanvasProvider` под теми же именами, что и в `src/app/editor/page.tsx`; набор полей описан типом `EditorCanvasValue`. [canvas-block.tsx](./canvas-block.tsx)
- `BoardToolbar` рисует панель над доской (шасси и масштаб), `RobotStatusBar` — строку состояния робота с переподключением. [board-toolbar.tsx](./board-toolbar.tsx)
- `BLOCK_CATEGORIES` и `PALETTE_FILTERS` описывают категории и блоки палитры с подписями, значками и цветами. [palette-catalog.ts](./palette-catalog.ts)
- `pointerOver`, `pointerInRect`, `panelOverlapsControls` и тип `DragGesture` описывают попадание указателя и жесты перетаскивания на доске. [editor-pointer.ts](./editor-pointer.ts)

## Invariants

- `ControllerButtonBlock` использует пары `controlId` и `input`, если передан список `controls`. При смене элемента поле `input` сбрасывается. Без списка доступны прежние кнопки пульта. [controller-blocks.tsx](./controller-blocks.tsx)
- `ControlAreaView` отключает кнопки при редактировании и при ошибке конкретного входа. Перемещение и изменение размера элемента учитывают масштаб, границы области и пересечения с другими элементами. Компонент передаёт логические события, а отправкой команд управляет среда выполнения контроллера. [control-area.tsx](./control-area.tsx)

- Список устройств на портах приходит от хаба строкой `SOCER_PORTS|A:motor,C:ultrasonic,…` при запуске и при каждом подключении или отключении кабеля. Хаб проверяет по одному порту каждые 100 мс, полный проход занимает около 0,6 с. Версия программы хаба при этом поднята до 7 (звук поднял её до 8), поэтому хаб со старой программой получит новую при подключении.

- «Когда» — корневой блок, как «Кнопка»: он не встаёт под другие блоки и не имеет «рта». Под ним можно ставить любые блоки, в том числе «Повторять» и «Если». Действия срабатывают, когда условие становится верным, и не повторяются, пока оно не станет неверным. Работает при запуске из редактора (пробный режим и живой пульт); в Python-экспорт не попадает, и код об этом говорит.

## Side Effects

- `ControlAreaView` захватывает указатель при перетаскивании, держит локальный предпросмотр и передаёт завершённые изменения вызывающему коду. [control-area.tsx](./control-area.tsx)
- `useRobotSession` создаёт сессию через `createControllerSession(createBluetoothTransport())`, подписывается на неё и освобождает при размонтировании. [robot-session.tsx](./robot-session.tsx)

## Verification

- Из корня репозитория запустите `npm test`. Набор включает симуляцию контроллера.
