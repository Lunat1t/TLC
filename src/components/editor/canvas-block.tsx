"use client"

import * as React from "react"
import { AlertTriangle, ArrowRight, Cog, GitBranch } from "lucide-react"
import { ConditionSlot } from "@/components/editor/condition-slot"
import {
  BlockErrorBar,
  ChassisBlock,
  ControllerButtonBlock,
  ControllerStopBlock,
  SensorBlock,
} from "@/components/editor/controller-blocks"
import { type DragGesture } from "@/components/editor/editor-pointer"
import { LoopBlock } from "@/components/editor/loop-block"
import { ModuleBar } from "@/components/editor/module-bar"
import { SoundBlock } from "@/components/editor/sound-block"
import { VariableCheckBlock, VariableSetBlock, WaitBlock } from "@/components/editor/variable-blocks"
import { SpeedBlock } from "@/components/editor/speed-block"
import { WhenBlock } from "@/components/editor/when-block"
import { isConditionType, sensorPortsFor } from "@/lib/block-registry"
import { type ControlInstance, type ControlLayout } from "@/lib/control-workspace"
import { type DriveSettings } from "@/lib/controller-program"
import { type SessionState } from "@/lib/controller-runtime"
import { type RobotProject } from "@/lib/projects"
import {
  type BranchSlot,
  IF_INDENT,
  IF_MID_HEIGHT,
  IF_TOP_HEIGHT,
  type MotorDirection,
  type MotorPanelButton,
  type WorkspaceBlock,
  type WorkspaceSheet,
  blockTotalHeight,
  chainIds,
  conditionSlotX,
  ifInnerHeight,
  hasConditionSlot,
  isContainerType,
  isPairedBlock,
  removeBlock,
  updateDrive,
} from "@/lib/workspace"

// Один блок на доске редактора: оформление, порты, модули и кнопки.
// Состояние и действия редактора приходят из EditorCanvasProvider под теми же именами, что и в
// src/app/editor/page.tsx, поэтому разметка перенесена без изменений.

export type EditorCanvasValue = {
  blocks: WorkspaceBlock[]
  buttonDrag: { blockId: string; color: MotorPanelButton; pointerId: number; startX: number; startY: number; dx: number; dy: number; } | null
  checking: boolean
  controlLayout: ControlLayout
  controllerControls: ControlInstance[]
  controllerErrorsByBlockId: Map<string, string>
  currentSheet: WorkspaceSheet
  dispatchControl: (target: { controlId: string; input: string; }, event: "pressed" | "released") => void
  finishBlockMove: (id: string, x: number, y: number, snap?: boolean) => void
  gesture: DragGesture | null
  inputErrors: Record<string, string>
  justAddedId: string | null
  justSnappedHeadId: string | null
  justSnappedIds: string[]
  motorPorts: string[]
  openChassisDialog: () => void
  panelResize: { id: string; width: number; height: number; } | null
  pressedPanelButtons: string[]
  previewSound: (soundId: string, volume: number) => Promise<{ ok: boolean; error?: string; }>
  project: RobotProject | null
  projectChassis: { configured: boolean; settings: DriveSettings; }
  resizeMotorPanel: (e: React.PointerEvent<HTMLButtonElement>, block: WorkspaceBlock) => void
  robotState: SessionState
  saveBlocks: (nextBlocks: WorkspaceBlock[]) => Promise<boolean>
  selectedId: string | null
  setButtonDrag: React.Dispatch<React.SetStateAction<{ blockId: string; color: MotorPanelButton; pointerId: number; startX: number; startY: number; dx: number; dy: number; } | null>>
  setGesture: React.Dispatch<React.SetStateAction<DragGesture | null>>
  setPanelErrorModal: React.Dispatch<React.SetStateAction<string | null>>
  setPressedPanelButtons: React.Dispatch<React.SetStateAction<string[]>>
  setSelectedId: React.Dispatch<React.SetStateAction<string | null>>
  sheetControlIds: Set<string>
  snapTargetSlot: { id: string; branch?: BranchSlot; } | null
  stopSoundPreview: () => void
  variableNames: string[]
  variableValues: Record<string, number> | undefined
  zoom: number
}

const EditorCanvasContext = React.createContext<EditorCanvasValue | null>(null)

export const EditorCanvasProvider = EditorCanvasContext.Provider

function useEditorCanvas(): EditorCanvasValue {
  const value = React.useContext(EditorCanvasContext)
  if (!value) throw new Error("CanvasBlock must be rendered inside EditorCanvasProvider")
  return value
}

export function CanvasBlock({ block }: { block: WorkspaceBlock }) {
  const {
    blocks,
    buttonDrag,
    checking,
    controlLayout,
    controllerControls,
    controllerErrorsByBlockId,
    currentSheet,
    dispatchControl,
    finishBlockMove,
    gesture,
    inputErrors,
    justAddedId,
    justSnappedHeadId,
    justSnappedIds,
    motorPorts,
    openChassisDialog,
    panelResize,
    pressedPanelButtons,
    previewSound,
    project,
    projectChassis,
    resizeMotorPanel,
    robotState,
    saveBlocks,
    selectedId,
    setButtonDrag,
    setGesture,
    setPanelErrorModal,
    setPressedPanelButtons,
    setSelectedId,
    sheetControlIds,
    snapTargetSlot,
    stopSoundPreview,
    variableNames,
    variableValues,
    zoom,
  } = useEditorCanvas()

  const isMoving =
    gesture?.kind === "block" &&
    gesture.moved &&
    gesture.moving.includes(block.id)

  let magneticPullX = 0
  let magneticPullY = 0
  if (isMoving && snapTargetSlot && gesture?.kind === "block") {
    const targetBlock = blocks.find(
      (b) => b.id === snapTargetSlot.id
    )
    const draggedRoot = blocks.find(
      (b) => b.id === gesture.id
    )
    if (targetBlock && draggedRoot) {
      const rawRootX = draggedRoot.x + gesture.dx
      const rawRootY = draggedRoot.y + gesture.dy
      const isCondBranch =
        snapTargetSlot.branch === "condition" &&
        hasConditionSlot(targetBlock.type)
      const isBodyBranch =
        snapTargetSlot.branch === "body" &&
        isContainerType(targetBlock.type)
      const isElseBranch =
        snapTargetSlot.branch === "else" &&
        targetBlock.type === "if"
      const snapX = isCondBranch
        ? targetBlock.x + conditionSlotX(targetBlock.type)
        : isBodyBranch || isElseBranch
          ? targetBlock.x + IF_INDENT
          : targetBlock.x
      const snapY = isCondBranch
        ? targetBlock.y + 11
        : isBodyBranch
        ? targetBlock.y + IF_TOP_HEIGHT - 4
        : isElseBranch
          ? targetBlock.y +
            IF_TOP_HEIGHT +
            ifInnerHeight(blocks, targetBlock.id, "body") +
            IF_MID_HEIGHT -
            4
          : targetBlock.y +
            blockTotalHeight(blocks, targetBlock.id) -
            4
      magneticPullX = (snapX - rawRootX) * 0.42
      magneticPullY = (snapY - rawRootY) * 0.42
    }
  }

  const panelArea = block.type === "motor-buttons" && block.controlAreaId
    ? controlLayout.areas.find((area) => area.id === block.controlAreaId && area.sheetId === currentSheet.id)
    : undefined
  const panelWidth = block.width || 180
  const panelHeight = block.height || 132
  const rawDisplayX = isMoving
    ? Math.round(block.x + gesture.dx + magneticPullX)
    : block.x
  const rawDisplayY = isMoving
    ? Math.round(block.y + gesture.dy + magneticPullY)
    : block.y
  const displayX = panelArea && isMoving
    ? Math.max(panelArea.x, Math.min(panelArea.x + panelArea.width - panelWidth, rawDisplayX))
    : rawDisplayX
  const displayY = panelArea && isMoving
    ? Math.max(panelArea.y + 44, Math.min(panelArea.y + panelArea.height - panelHeight, rawDisplayY))
    : rawDisplayY
  const paired = isPairedBlock(block)
  if (isConditionType(block.type) && block.branch === "condition" && !isMoving) {
    return null
  }
  const isIfBlock = block.type === "if"
  const isLoopBlock = block.type === "loop"
  const isContainerBlock = isIfBlock || isLoopBlock
  const isSensorBlock = block.type === "sensor"
  const isChassisBlock = block.type === "chassis"
  const motorBlock = block.type === "drive" || paired
  const isButtonBlock = block.type === "button"
  const isWhenBlock = block.type === "when"
  const isStopBlock = block.type === "stop"
  const isSoundBlock = block.type === "sound"
  const isWaitBlock = block.type === "wait"
  const isVarSetBlock = block.type === "var-set"
  const isVarCheckBlock = block.type === "var-check"
  const isVariableBlock = isVarSetBlock || isVarCheckBlock
  const isSpeedBlock = block.type === "set-speed"
  // Простые действия без портов: общий вид, цвет задаёт категория.
  const isPlainBlock = isSoundBlock || isWaitBlock || isVariableBlock || isSpeedBlock
  const isMotorButtons = block.type === "motor-buttons"
  const blockError = controllerErrorsByBlockId.get(block.id)
  const isSelected = block.id === selectedId
  const isSnapTarget = block.id === snapTargetSlot?.id
  const hasChild = blocks.some(
    (b) => b.parentId === block.id && !b.branch
  )
  const isConnected = Boolean(block.parentId)
  const isJustAdded = justAddedId === block.id
  const isJustSnapped = justSnappedIds.includes(block.id)
  const isJustSnappedHead = justSnappedHeadId === block.id
  const modules = block.modules || []
  const bodySpineHeight = isContainerBlock
    ? ifInnerHeight(blocks, block.id, "body")
    : 0
  const elseSpineHeight = isIfBlock
    ? ifInnerHeight(blocks, block.id, "else")
    : 0

  const radiusClass = isContainerBlock
    ? ""
    : isButtonBlock || isWhenBlock
      ? `rounded-t-md ${
          hasChild ? "rounded-b-[5px]" : "rounded-b-md"
        }`
      : motorBlock || isStopBlock || isChassisBlock || isSensorBlock || isPlainBlock
        ? `${isConnected ? "rounded-t-[5px]" : "rounded-t-md"} ${
            hasChild ? "rounded-b-[5px]" : "rounded-b-md"
          }`
        : `rounded-t-md ${
            hasChild ? "rounded-b-[5px]" : "rounded-b-md"
          }`

  return (
    <div
      key={block.id}
      data-canvas-block="true"
      data-block-id={block.id}
      inert={checking && !isMotorButtons ? true : undefined}
      tabIndex={checking && isMotorButtons ? -1 : 0}
      role={motorBlock || isChassisBlock || isContainerBlock || isWhenBlock || isStopBlock || isSensorBlock || isPlainBlock || isMotorButtons ? "group" : "button"}
      aria-label={
        isLoopBlock
          ? "Блок цикла Повторять. Перетащите за заголовок"
          : isIfBlock
          ? "Блок условия Если Иначе. Перетащите за заголовок"
          : isWhenBlock
            ? "Блок События Когда. Перетащите за заголовок"
          : isButtonBlock
            ? "Кнопка пульта. Перетащите за заголовок"
          : isMotorButtons
            ? checking ? "Панель цветных кнопок" : "Панель цветных кнопок. Перетащите за фон"
            : isSensorBlock
              ? "Блок датчика. Перетащите за заголовок"
            : isSoundBlock
              ? "Блок звука. Перетащите за заголовок"
            : isWaitBlock
              ? "Блок Ждать. Перетащите за заголовок"
            : isSpeedBlock
              ? "Блок скорости. Перетащите за фон"
            : isVariableBlock
              ? "Блок переменной. Перетащите за фон"
            : isStopBlock
              ? "Стоп мотора. Перетащите за заголовок"
              : isChassisBlock
                ? "Блок движения шасси Ехать. Перетащите за заголовок"
                : motorBlock
                  ? paired
                    ? "Связанные моторы. Перетащите за заголовок"
                    : "Блок движения мотора. Перетащите заголовок"
                  : "Когда программа запускается. Стрелки перемещают, Delete удаляет"
      }
      style={{
        left: `${displayX}px`,
        top: `${displayY}px`,
        ...(isMotorButtons ? {width:panelResize?.id===block.id?panelResize.width:panelWidth,height:panelResize?.id===block.id?panelResize.height:panelHeight} : {}),
      }}
      onPointerDown={(e) => {
        if (
          e.button !== 0 ||
          (e.target as HTMLElement).closest(
            "button, select, input"
          ) ||
          (isMotorButtons && (checking || !(e.target as HTMLElement).closest("[data-panel-drag]")))
        )
          return
        e.preventDefault()
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        setSelectedId(block.id)
        setGesture({
          kind: "block",
          id: block.id,
          startX: e.clientX,
          startY: e.clientY,
          originX: block.x,
          originY: block.y,
          moving: chainIds(blocks, block.id),
          moved: false,
          dx: 0,
          dy: 0,
        })
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (checking && isMotorButtons) {
          if (["Delete", "Backspace", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault()
          }
          return
        }
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault()
          setSelectedId(null)
          saveBlocks(removeBlock(blocks, block.id))
          return
        }
        const offsets: Record<string, [number, number]> = {
          ArrowLeft: [-16, 0],
          ArrowRight: [16, 0],
          ArrowUp: [0, -16],
          ArrowDown: [0, 16],
        }
        if (!offsets[e.key]) return
        e.preventDefault()
        const [dx, dy] = offsets[e.key]
        setSelectedId(block.id)
        finishBlockMove(block.id, block.x + dx, block.y + dy)
      }}
      data-block-cat={isMotorButtons ? undefined : isContainerBlock ? "logic" : isSensorBlock ? "sensors" : isSoundBlock ? "sound" : isVariableBlock ? "variables" : isWaitBlock ? "logic-action" : isStopBlock || isChassisBlock || isSpeedBlock || motorBlock ? "motion" : "events"}
      className={`absolute touch-none select-none ${checking && isMotorButtons ? "cursor-default" : "cursor-grab"} ${
        isMoving
          ? "z-30 cursor-grabbing scale-[1.02] shadow-2xl"
          : checking && isMotorButtons
            ? "z-40 transition-[left,top,box-shadow] duration-200 ease-out"
            : "z-10 transition-[left,top,box-shadow] duration-200 ease-out"
      } has-[[aria-expanded="true"]]:z-40 ${radiusClass} ${
        isContainerBlock
          ? "pointer-events-none text-[#252221]"
          : isMotorButtons
            ? `${buttonDrag?.blockId === block.id ? "overflow-visible" : "overflow-hidden"} rounded-md border border-[#1d1b1a73] bg-[#faf5ec] text-[#252221]`
          : isButtonBlock || isWhenBlock
            ? "w-max min-h-[58px] bg-[#f8f2e7] text-[#252221] border-l-4 border-[#e85d2a]"
            : isSensorBlock
              ? "w-max min-h-[64px] bg-[#f8f2e7] text-[#252221] border-l-4 border-[#d12f20]"
            : isPlainBlock
              ? "w-max min-h-[64px] bg-[#f8f2e7] text-[#252221] border-l-4"
            : isStopBlock
              ? "w-max min-h-[64px] bg-[#f8f2e7] text-[#252221] border-l-4 border-[#b1372c]"
              : isChassisBlock
                ? "w-max min-h-[64px] bg-[#f8f2e7] text-[#252221] border-l-4 border-[#a8211a]"
                : motorBlock
                  ? paired
                    ? "w-max min-h-[64px] bg-[#393533] text-white"
                    : "w-max min-h-[64px] bg-[#625c54] text-white"
                  : "w-[320px] min-h-[58px] bg-[#f59e0b] text-white px-5 flex items-center"
      } ${
        isJustAdded ? "animate-lego-spawn" : ""
      } ${
        isJustSnapped ? "animate-lego-snap" : ""
      } ${
        !isContainerBlock && !isMotorButtons && blockError
          ? "ring-2 ring-[#dc2626]"
          : ""
      } ${
        !isContainerBlock && isSelected
          ? "outline outline-2 outline-[#252221]"
          : ""
      } ${
        !isContainerBlock && isSnapTarget
          ? "ring-4 ring-[#fbbf24] shadow-[0_3px_0_rgba(29,27,26,0.16)]"
          : ""
      }`}
    >
      {/* Top LEGO connector stud for motor, chassis, if, and stop blocks */}
      {(motorBlock || isChassisBlock || isContainerBlock || isStopBlock || isSensorBlock || isPlainBlock) && (
        <span
          aria-hidden="true"
          className={`block-fill absolute -top-[8px] left-[32px] w-[44px] h-[11px] rounded-t-[6px] pointer-events-auto ${
            isContainerBlock
              ? "bg-[#f8f2e7]"
              : isSensorBlock
                ? "bg-[#d12f20]"
              : isPlainBlock
                ? "bg-[#7a3e8c]"
              : isStopBlock
                ? "bg-[#b1372c]"
                : isChassisBlock
                  ? "bg-[#d12f20]"
                  : paired
                    ? "bg-[#393533]"
                    : "bg-[#625c54]"
          }`}
        />
      )}

      {/* LEGO Click-Snap Flash Ripple when block locks onto parent */}
      {isJustSnappedHead && (
        <span
          aria-hidden="true"
          className="absolute -top-[6px] left-[16px] w-[180px] h-[10px] rounded-full bg-gradient-to-r from-[#fef08a] via-white to-transparent pointer-events-none z-40 animate-lego-flash"
        />
      )}

      {/* Block Content */}
      {isMotorButtons ? (
        <div data-button-panel="true" data-panel-drag={!checking ? "true" : undefined} className="relative flex h-full w-full flex-col">
          {(() => {
            const hiddenButtons = block.hiddenControlButtons || []
            const colors = (["blue", ...(block.controlModules || [])] as MotorPanelButton[])
              .filter(color => !hiddenButtons.includes(color))
            const panelErrors = [...new Set(colors.map(color => inputErrors[`${block.id}:${color}`]).filter(Boolean))]
            const paint: Record<MotorPanelButton, { face: string; shade: string }> = {
              blue: { face: "#a8211a", shade: "#383530" },
              red: { face: "#d9473d", shade: "#a92b26" },
              green: { face: "#32a66a", shade: "#21804e" },
              yellow: { face: "#edc13d", shade: "#7e766b" },
            }
            const fourButtonPositions: Record<string, string> = {
              red: "col-start-2 row-start-1",
              blue: "col-start-1 row-start-2",
              green: "col-start-3 row-start-2",
              yellow: "col-start-2 row-start-3",
            }
            const nextColor = (["blue", "red", "green", "yellow"] as const).find(
              (color) => !colors.includes(color)
            )
            const panelWidth = panelResize?.id === block.id ? panelResize.width : block.width || 180
            const panelHeight = panelResize?.id === block.id ? panelResize.height : block.height || 132
            const isCross = colors.length === 4
            const itemCount = colors.length + (!checking && nextColor ? 1 : 0)
            const buttonSize = Math.max(20, Math.min(
              64,
              isCross
                ? Math.floor(Math.min((panelWidth - 24) / 3, (panelHeight - 20) / 3))
                : Math.floor(Math.min(
                    (panelWidth - 16 - 8 * Math.max(0, itemCount - 1)) / Math.max(1, itemCount),
                    panelHeight - 16
                  ))
            ))
            const startButtonDrag = (e: React.PointerEvent<HTMLButtonElement>, color: MotorPanelButton) => {
              if (e.button !== 0) return
              e.preventDefault()
              e.stopPropagation()
              if (checking) {
                if (!['trial-running','live-running'].includes(robotState.program)) return
                const key = `${block.id}:${color}`
                if (inputErrors[key]) return
                try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* Ignore synthetic or unsupported pointer capture */ }
                setPressedPanelButtons(previous => previous.includes(key) ? previous : [...previous,key])
                dispatchControl({controlId:block.id,input:color},'pressed')
                return
              }
              e.currentTarget.setPointerCapture(e.pointerId)
              setSelectedId(block.id)
              setButtonDrag({blockId:block.id,color,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,dx:0,dy:0})
            }
            const moveButtonDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
              setButtonDrag(prev => prev?.blockId === block.id && prev.pointerId === e.pointerId
                ? {...prev,dx:e.clientX-prev.startX,dy:e.clientY-prev.startY}
                : prev)
            }
            const finishButtonDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
              const drag = buttonDrag
              if (!drag || drag.blockId !== block.id || drag.pointerId !== e.pointerId) return
              const panelRect = e.currentTarget.closest("[data-button-panel]")?.getBoundingClientRect()
              const dragged = Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY) > 5
              const outside = !panelRect || e.clientX < panelRect.left || e.clientX > panelRect.right || e.clientY < panelRect.top || e.clientY > panelRect.bottom
              setButtonDrag(null)
              if (!dragged || !outside || !project) return
              saveBlocks(blocks.map(item => {
                if (item.id !== block.id) return item
                if (drag.color === "blue") return {...item,hiddenControlButtons:[...new Set([...(item.hiddenControlButtons||[]),drag.color])]}
                return {...item,controlModules:(item.controlModules||[]).filter(color=>color!==drag.color)}
              }))
            }
            return (
              <>
          {panelErrors.length > 0 && (
            <button
              type="button"
              title={panelErrors[0]}
              aria-label={`Показать причину ошибки: ${panelErrors[0]}`}
              aria-haspopup="dialog"
              onPointerDown={e => e.stopPropagation()}
              onClick={e => {
                e.stopPropagation()
                setPanelErrorModal(panelErrors.join("\n"))
              }}
              className="pointer-events-auto absolute left-1 top-1 z-20 grid size-5 place-items-center rounded-full bg-[#dc2626] text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-700"
            >
              <AlertTriangle size={12} strokeWidth={2.6} aria-hidden="true" />
            </button>
          )}
              <div
                className={isCross
                  ? "grid min-h-0 flex-1 content-center justify-center gap-0.5 p-1"
                  : "flex min-h-0 flex-1 items-center justify-center gap-2 p-2"}
                style={isCross ? {gridTemplateColumns:`repeat(3, ${buttonSize}px)`,gridTemplateRows:`repeat(3, ${buttonSize}px)`} : undefined}
              >
                {colors.map((color) => (
                  <button
                    type="button"
                    key={color}
                    aria-label={`${({blue:"Синяя",red:"Красная",green:"Зелёная",yellow:"Жёлтая"} as Record<MotorPanelButton,string>)[color]} кнопка${checking?"":". Перетащите за пределы панели, чтобы удалить"}`}
                    aria-pressed={pressedPanelButtons.includes(`${block.id}:${color}`)}
                    title={checking?"Нажмите для управления":"Перетащите за пределы панели, чтобы удалить"}
                    className={`block touch-none appearance-none p-0 rounded-full border border-black/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-700 ${checking?"cursor-pointer":"cursor-grab"} ${isCross ? fourButtonPositions[color] : ""} ${buttonDrag?.blockId === block.id && buttonDrag.color === color ? "z-30 cursor-grabbing opacity-80" : ""}`}
                    style={{
                      width: buttonSize,
                      height: buttonSize,
                      background: paint[color].face,
                      boxShadow: `inset 0 -${Math.max(3,Math.round(buttonSize*0.12))}px ${paint[color].shade},0 2px 3px #928b80`,
                      transform: buttonDrag?.blockId === block.id && buttonDrag.color === color
                        ? `translate(${buttonDrag.dx/zoom}px,${buttonDrag.dy/zoom}px) scale(1.08)`
                        : pressedPanelButtons.includes(`${block.id}:${color}`) ? "translateY(3px) scale(0.96)"
                        : undefined,
                    }}
                    onPointerDown={e=>startButtonDrag(e,color)}
                    onPointerMove={moveButtonDrag}
                    onPointerUp={e=>{
                      if (checking) {
                        e.stopPropagation()
                        const key=`${block.id}:${color}`
                        setPressedPanelButtons(previous=>previous.filter(item=>item!==key))
                        dispatchControl({controlId:block.id,input:color},'released')
                      } else finishButtonDrag(e)
                    }}
                    onPointerCancel={e=>{
                      const key=`${block.id}:${color}`
                      if (checking) {setPressedPanelButtons(previous=>previous.filter(item=>item!==key));dispatchControl({controlId:block.id,input:color},'released')}
                      else setButtonDrag(prev=>prev?.blockId===block.id&&prev.pointerId===e.pointerId?null:prev)
                    }}
                    onLostPointerCapture={() => {
                      if (!checking) return
                      const key = `${block.id}:${color}`
                      setPressedPanelButtons(previous => previous.filter(item => item !== key))
                      dispatchControl({controlId:block.id,input:color}, 'released')
                    }}
                    onBlur={() => {
                      if (!checking) return
                      const key = `${block.id}:${color}`
                      setPressedPanelButtons(previous => previous.filter(item => item !== key))
                      dispatchControl({controlId:block.id,input:color}, 'released')
                    }}
                    onKeyDown={e=>{
                      if (!checking || (e.key!==" "&&e.key!=="Enter") || e.repeat) return
                      e.preventDefault();const key=`${block.id}:${color}`
                      if (inputErrors[key]) return
                      setPressedPanelButtons(previous=>previous.includes(key)?previous:[...previous,key])
                      dispatchControl({controlId:block.id,input:color},'pressed')
                    }}
                    onKeyUp={e=>{
                      if (!checking || (e.key!==" "&&e.key!=="Enter")) return
                      e.preventDefault();const key=`${block.id}:${color}`
                      setPressedPanelButtons(previous=>previous.filter(item=>item!==key))
                      dispatchControl({controlId:block.id,input:color},'released')
                    }}
                  />
                ))}
                {!checking && nextColor && block.controlAreaId && (
                  <button
                    type="button"
                    aria-label="Добавить кнопку в панель"
                    data-module-picker="true"
                    onClick={() => {
                      if (!project) return
                      saveBlocks(blocks.map(item => {
                        if (item.id !== block.id) return item
                        if (nextColor === "blue") return {...item,hiddenControlButtons:(item.hiddenControlButtons||[]).filter(color=>color!=="blue")}
                        return {...item,controlModules:[...(item.controlModules||[]),nextColor]}
                      }))
                    }}
                    style={{width:buttonSize,height:buttonSize}}
                    className="grid shrink-0 place-items-center rounded-full border border-[#1d1b1a73] bg-white text-lg font-bold text-[#3a3634]"
                  >+</button>
                )}
              </div>
              </>
            )
          })()}
          {!checking && <button type="button" aria-label="Изменить размер панели кнопок" onPointerDown={e=>resizeMotorPanel(e,block)} className="absolute bottom-0 right-0 z-20 grid h-6 w-6 cursor-nwse-resize place-items-center rounded-tl bg-white/80 text-sm text-[#3a3634]">◢</button>}
        </div>
      ) : isContainerBlock || isWhenBlock ? (
        (() => {
          const conditionBlock = blocks.find(
            (b) => b.parentId === block.id && b.branch === "condition"
          )
          const isDraggingCondition =
            conditionBlock &&
            gesture?.kind === "block" &&
            gesture.moved &&
            gesture.moving.includes(conditionBlock.id)
          const isConditionSnap =
            snapTargetSlot?.id === block.id &&
            snapTargetSlot.branch === "condition"
          const condError = conditionBlock
            ? controllerErrorsByBlockId.get(conditionBlock.id)
            : undefined
          const conditionSlot = (
            <ConditionSlot
              variableNames={variableNames}
              variableValues={variableValues}
              conditionBlock={conditionBlock}
              dragging={Boolean(isDraggingCondition)}
              snapping={isConditionSnap}
              errorMessage={condError}
              liveReady={robotState.transport === "ready"}
              sensorDistances={robotState.sensorDistances}
              sensorTelemetry={robotState.sensorTelemetry}
              sensorPorts={sensorPortsFor(project?.hub)}
              onChange={(changes) => {
                if (!project || !conditionBlock) return
                saveBlocks(
                  updateDrive(blocks, conditionBlock.id, changes, project.hub)
                )
              }}
              onRemove={() => {
                if (!conditionBlock) return
                setSelectedId(null)
                saveBlocks(removeBlock(blocks, conditionBlock.id))
              }}
              onStartDrag={(e) => {
                if (!conditionBlock) return
                e.preventDefault()
                e.stopPropagation()
                e.currentTarget.setPointerCapture(e.pointerId)
                setSelectedId(conditionBlock.id)
                setGesture({
                  kind: "block",
                  id: conditionBlock.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  originX: conditionBlock.x,
                  originY: conditionBlock.y,
                  moving: chainIds(blocks, conditionBlock.id),
                  moved: false,
                  dx: 0,
                  dy: 0,
                })
              }}
            />
          )
          if (isWhenBlock) {
            return <WhenBlock conditionSlot={conditionSlot} errorMessage={blockError || condError} />
          }
          if (isLoopBlock) {
            return (
              <LoopBlock
                block={block}
                bodyHeight={bodySpineHeight}
                isConnected={isConnected}
                hasChild={hasChild}
                isSelected={isSelected}
                isSnapTarget={isSnapTarget}
                hasError={Boolean(blockError || condError)}
                errorMessage={blockError || condError}
                conditionSlot={conditionSlot}
                onChange={(changes) => {
                  if (!project) return
                  saveBlocks(updateDrive(blocks, block.id, changes, project.hub))
                }}
              />
            )
          }
          return (
        <div className="flex flex-col items-start">
          {/* 1. Top Header Bar of E-shaped If/Else block */}
          <div
            className={`block-fill pointer-events-auto relative flex flex-nowrap items-center min-h-[58px] h-[58px] w-max min-w-[220px] px-5 gap-3 bg-[#f8f2e7] border-l-4 border-[#837b70] ${
              isConnected
                ? "rounded-tl-[5px] rounded-tr-md"
                : "rounded-t-md"
            } rounded-br-md ${
              isSelected
                ? "outline outline-2 outline-[#252221]"
                : isSnapTarget
                  ? "ring-4 ring-[#fbbf24]"
                  : blockError || condError
                    ? "ring-2 ring-[#dc2626]"
                    : ""
            }`}
          >
            {/* Inner top LEGO stud pointing down into the first C-mouth ("Если") */}
            <span
              aria-hidden="true"
              className="block-fill absolute -bottom-[7px] left-[60px] w-[44px] h-[10px] rounded-b-[6px] bg-[#f8f2e7] z-20"
            />

            <span className="inline-flex items-center gap-1.5 text-[16px] font-bold whitespace-nowrap tracking-tight">
              <GitBranch size={16} aria-hidden="true" className="shrink-0 text-[#837b70]" />
              <span>Если</span>
            </span>
            {conditionSlot}
          </div>

          {/* 2. First Left Vertical Spine ("Если" branch mouth) */}
          <div
            style={{ height: `${bodySpineHeight}px` }}
            className="relative flex items-center"
          >
            <div className="block-fill pointer-events-auto w-[28px] h-full bg-[#f8f2e7]" />
          </div>

          {/* 3. Middle Bar ("Иначе") */}
          <div className="block-fill pointer-events-auto relative flex items-center w-[220px] h-[48px] px-5 bg-[#f8f2e7] rounded-r-md">
            {/* Top LEGO stud to lock with last block in "Если" branch */}
            <span
              aria-hidden="true"
              className="block-fill absolute -top-[8px] left-[60px] w-[44px] h-[10px] rounded-t-[6px] bg-[#f8f2e7]"
            />
            {/* Bottom LEGO stud pointing down into the second C-mouth ("Иначе") */}
            <span
              aria-hidden="true"
              className="block-fill absolute -bottom-[7px] left-[60px] w-[44px] h-[10px] rounded-b-[6px] bg-[#f8f2e7] z-20"
            />
            <span className="text-[16px] font-bold whitespace-nowrap tracking-tight">
              Иначе
            </span>
          </div>

          {/* 4. Second Left Vertical Spine ("Иначе" branch mouth) */}
          <div
            style={{ height: `${elseSpineHeight}px` }}
            className="relative flex items-center"
          >
            <div className="block-fill pointer-events-auto w-[28px] h-full bg-[#f8f2e7]" />
          </div>

          {/* 5. Bottom C-Foot */}
          <div
            className={`block-fill pointer-events-auto relative w-[220px] h-[28px] bg-[#f8f2e7] rounded-r-md ${
              hasChild ? "rounded-bl-[5px]" : "rounded-bl-md"
            }`}
          >
            {/* Top LEGO stud on C-foot to lock with last block in "Иначе" branch */}
            <span
              aria-hidden="true"
              className="block-fill absolute -top-[8px] left-[60px] w-[44px] h-[10px] rounded-t-[6px] bg-[#f8f2e7]"
            />
          </div>
          {(blockError || condError) && (
            <div className="pointer-events-auto">
              <BlockErrorBar errorMessage={blockError || condError} />
            </div>
          )}
        </div>
          )
        })()
      ) : isSensorBlock ? (
        <SensorBlock
          block={block}
          liveReady={robotState.transport === "ready"}
          sensorDistances={robotState.sensorDistances}
          sensorTelemetry={robotState.sensorTelemetry}
          ports={sensorPortsFor(project?.hub)}
          errorMessage={blockError}
          onChange={(changes) => {
            if (!project) return
            saveBlocks(
              updateDrive(blocks, block.id, changes, project.hub)
            )
          }}
        />
      ) : isButtonBlock ? (
        <ControllerButtonBlock
          block={block}
          controls={controllerControls}
          sheetControlIds={sheetControlIds}
          ports={motorPorts}
          isConnected={isConnected}
          hasChild={hasChild}
          errorMessage={blockError}
          onChange={(changes) => {
            if (!project) return
            saveBlocks(
              blocks.map((b) =>
                b.id === block.id ? { ...b, ...changes } : b
              )
            )
          }}
        />
      ) : isWaitBlock ? (
        <WaitBlock
          block={block}
          errorMessage={blockError}
          onChange={(changes) => {
            if (!project) return
            saveBlocks(updateDrive(blocks, block.id, changes, project.hub))
          }}
        />
      ) : isSpeedBlock ? (
        <SpeedBlock
          block={block}
          errorMessage={blockError}
          onChange={(changes) => {
            if (!project) return
            saveBlocks(updateDrive(blocks, block.id, changes, project.hub))
          }}
        />
      ) : isVarSetBlock ? (
        <VariableSetBlock
          block={block}
          names={variableNames}
          current={variableValues?.[block.variable ?? ""]}
          errorMessage={blockError}
          onChange={(changes) => {
            if (!project) return
            saveBlocks(updateDrive(blocks, block.id, changes, project.hub))
          }}
        />
      ) : isVarCheckBlock ? (
        <VariableCheckBlock
          block={block}
          names={variableNames}
          current={variableValues?.[block.variable ?? ""]}
          errorMessage={blockError}
          onChange={(changes) => {
            if (!project) return
            saveBlocks(updateDrive(blocks, block.id, changes, project.hub))
          }}
        />
      ) : isSoundBlock ? (
        <SoundBlock
          block={block}
          onPreview={previewSound}
          onStopPreview={stopSoundPreview}
          errorMessage={blockError}
          onChange={(changes) => {
            if (!project) return
            saveBlocks(updateDrive(blocks, block.id, changes, project.hub))
          }}
        />
      ) : isStopBlock ? (
        <ControllerStopBlock
          block={block}
          ports={motorPorts}
          isConnected={isConnected}
          hasChild={hasChild}
          errorMessage={blockError}
          onChange={(changes) => {
            if (!project) return
            saveBlocks(
              updateDrive(blocks, block.id, changes, project.hub)
            )
          }}
        />
      ) : isChassisBlock ? (
        <ChassisBlock
          block={block}
          chassisConfigured={projectChassis.configured}
          errorMessage={blockError}
          onOpenChassis={openChassisDialog}
          onChange={(changes) => {
            if (!project) return
            saveBlocks(
              updateDrive(blocks, block.id, changes, project.hub)
            )
          }}
        />
      ) : !motorBlock ? (
        <div className="text-[16px] font-bold tracking-tight whitespace-nowrap drop-shadow-xs">
          ▶ &nbsp;Когда программа запускается
        </div>
      ) : (
        <div className="flex flex-col">
        <div className="group flex flex-nowrap items-center min-h-[64px] px-5 gap-3">
          {/* Base inline action: Мотор [порт] [вперёд] */}
          <div className="shrink-0 flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-[16px] font-bold whitespace-nowrap tracking-tight">
              <Cog size={17} aria-hidden="true" className="shrink-0 opacity-95" />
              <span>Мотор</span>
            </span>
            <select
              aria-label={
                paired ? "Порт первого мотора" : "Порт мотора"
              }
              value={block.motor || "A"}
              onChange={(e) =>
                project &&
                saveBlocks(
                  updateDrive(
                    blocks,
                    block.id,
                    { motor: e.target.value },
                    project.hub
                  )
                )
              }
              className="h-[38px] rounded-md px-3.5 bg-white text-[#272423] font-bold text-[15px] shadow-xs cursor-pointer"
            >
              {motorPorts.map((port) => (
                <option key={port} value={port}>
                  {port}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label={
                paired
                  ? `Направление первого мотора: ${block.direction === "backward" ? "назад" : "вперёд"}`
                  : `Направление мотора: ${block.direction === "backward" ? "назад" : "вперёд"}`
              }
              aria-pressed={block.direction === "backward"}
              title={block.direction === "backward" ? "Назад (↺)" : "Вперёд (↻)"}
              onClick={() =>
                project &&
                saveBlocks(
                  updateDrive(
                    blocks,
                    block.id,
                    {
                      direction: (block.direction === "backward" ? "forward" : "backward") as MotorDirection,
                    },
                    project.hub
                  )
                )
              }
              className="min-h-[36px] min-w-[36px] h-[38px] w-[38px] rounded-md bg-white text-[#272423] hover:bg-[#f6eee1] font-bold text-lg shadow-xs grid place-items-center cursor-pointer"
            >
              {block.direction === "backward" ? "↺" : "↻"}
            </button>

            {paired && (
              <div className="shrink-0 flex flex-nowrap items-center gap-2.5">
                <span className="text-[16px] font-bold opacity-95 whitespace-nowrap">
                  и
                </span>
                <select
                  aria-label="Порт второго мотора"
                  value={block.motor2 || "B"}
                  onChange={(e) =>
                    project &&
                    saveBlocks(
                      updateDrive(
                        blocks,
                        block.id,
                        { motor2: e.target.value },
                        project.hub
                      )
                    )
                  }
                  className="h-[38px] rounded-md px-3.5 bg-white text-[#272423] font-bold text-[15px] shadow-xs cursor-pointer"
                >
                  {motorPorts.map((port) => (
                    <option key={port} value={port}>
                      {port}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label={`Направление второго мотора: ${block.direction2 === "backward" ? "назад" : "вперёд"}`}
                  aria-pressed={block.direction2 === "backward"}
                  title={block.direction2 === "backward" ? "Назад (↺)" : "Вперёд (↻)"}
                  onClick={() =>
                    project &&
                    saveBlocks(
                      updateDrive(
                        blocks,
                        block.id,
                        {
                          direction2: (block.direction2 === "backward" ? "forward" : "backward") as MotorDirection,
                        },
                        project.hub
                      )
                    )
                  }
                  className="min-h-[36px] min-w-[36px] h-[38px] w-[38px] rounded-md bg-white text-[#272423] hover:bg-[#f6eee1] font-bold text-lg shadow-xs grid place-items-center cursor-pointer shrink-0"
                >
                  {block.direction2 === "backward" ? "↺" : "↻"}
                </button>

              </div>
            )}
          </div>

          {/* Модули: таблетки и меню «+» — из общего реестра */}
          <ModuleBar
            blockType={block.type === "pair" ? "pair" : "drive"}
            block={block}
            subject="мотора"
            onChange={(changes) => {
              if (!project) return
              saveBlocks(updateDrive(blocks, block.id, changes, project.hub))
            }}
          />
        </div>
        <BlockErrorBar errorMessage={blockError} />
        </div>
      )}
    </div>
  )
}
