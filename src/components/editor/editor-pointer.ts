import { isPlaceableControl, type ControlArea, type ControlInstance } from "@/lib/control-workspace"
import type { BlockType, WorkspaceBlock } from "@/lib/workspace"

// Попадание указателя в элементы редактора и жесты перетаскивания на доске.

export function pointerOver(element: HTMLElement | null, x: number, y: number) {
  return element?.contains(document.elementFromPoint(x, y)) ?? false
}

export function pointerInRect(element: HTMLElement | null, x: number, y: number) {
  if (!element) return false
  const rect = element.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0) return false
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
}

export function panelOverlapsControls(
  area: ControlArea,
  controls: readonly ControlInstance[],
  panel: { x: number; y: number; width: number; height: number },
) {
  return controls.some(control => {
    if (control.areaId !== area.id || !isPlaceableControl(control.kind)) return false
    const left = area.x + control.x
    const top = area.y + 44 + control.y
    return panel.x < left + control.width && panel.x + panel.width > left
      && panel.y < top + control.height && panel.y + panel.height > top
  })
}

export function newId() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `block-${Date.now()}-${Math.random().toString(36).slice(2)}`
  )
}

export type DragGesture =
  | {
      kind: "pan"
      startX: number
      startY: number
      originPanX: number
      originPanY: number
    }
  | {
      kind: "block"
      id: string
      startX: number
      startY: number
      originX: number
      originY: number
      moving: string[]
      moved: boolean
      dx: number
      dy: number
    }
  | {
      kind: "palette"
      type: BlockType
      clientX: number
      clientY: number
      initialOverrides?: Partial<WorkspaceBlock>
    }
