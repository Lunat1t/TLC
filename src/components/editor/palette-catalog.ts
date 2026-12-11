import {
  ArrowDownUp,
  ArrowRight,
  ArrowRightLeft,
  Gamepad2,
  Gauge,
  Hourglass,
  LayoutGrid,
  Monitor,
  Navigation,
  Play,
  RectangleHorizontal,
  Repeat,
  Scale,
  Square,
  Variable,
  Volume2,
  Waves,
  Workflow,
  Zap,
} from "lucide-react"
import { DIRECTION_CONTROLS } from "@/lib/control-workspace"

// Категории и блоки палитры редактора: подписи, значки и цвета категорий.

export const ALL_BLOCKS = {
  id: "all",
  label: "Все блоки",
  icon: LayoutGrid,
  color: "#5f5951",
} as const

export const DISPLAY_LABEL = "Дисплей"
export const DISPLAY_SIZE = [224, 160] as const
export const GAUGE_LABEL = "Дальномер"

export const BLOCK_CATEGORIES = [
  {
    id: "events",
    label: "События",
    icon: Play,
    color: "#8a5f00",
    blocks: [
      { type: "start", label: "При запуске", icon: Play },
      { type: "when", label: "Когда", icon: Zap },
      { type: "button", event: "hold", label: "Кнопка пульта", icon: Gamepad2 },
    ],
  },
  {
    id: "motion",
    label: "Движение",
    icon: ArrowRight,
    color: "#1c6c8c",
    blocks: [
      { type: "chassis", label: "Ехать", icon: Navigation },
      { type: "drive", label: "Движение мотора", icon: ArrowRight },
      { type: "stop", label: "Стоп мотора", icon: Square },
      { type: "set-speed", label: "Скорость", icon: Gauge },
    ],
  },
  {
    id: "sensors",
    label: "Датчики",
    icon: Waves,
    color: "#3e7a2c",
    blocks: [
      { type: "sensor", label: "Датчик", icon: Waves },
    ],
  },
  {
    id: "sound",
    label: "Звук",
    icon: Volume2,
    color: "#7a3e8c",
    blocks: [
      { type: "sound", label: "Играть звук", icon: Volume2 },
    ],
  },
  {
    id: "variables",
    label: "Переменные",
    icon: Variable,
    color: "#9c2f5c",
    blocks: [
      { type: "var-set", label: "Задать переменную", icon: Variable },
      { type: "var-check", label: "Сравнить переменную", icon: Scale },
    ],
  },
  {
    id: "logic",
    label: "Логика",
    icon: Workflow,
    color: "#b4570a",
    blocks: [
      { type: "wait", label: "Ждать", icon: Hourglass },
      { type: "loop", label: "Повторять", icon: Repeat },
      { type: "if", label: "Если / иначе", icon: Workflow },
    ],
  },
  {
    id: "controls",
    label: "Пульт",
    icon: Gamepad2,
    color: "#4b3420",
    blocks: [
      { type: "area", label: "Область управления", icon: RectangleHorizontal },
      { type: "motor-buttons", label: "Кнопки моторов", icon: Gamepad2 },
      { type: "drive-turn", label: DIRECTION_CONTROLS["drive-turn"].label, icon: ArrowRightLeft },
      { type: "drive-linear", label: DIRECTION_CONTROLS["drive-linear"].label, icon: ArrowDownUp },
      { type: "display", label: DISPLAY_LABEL, icon: Monitor },
      { type: "distance-gauge", label: GAUGE_LABEL, icon: Waves },
    ],
  },
] as const

export const PALETTE_FILTERS = [ALL_BLOCKS, ...BLOCK_CATEGORIES]
export const COMPACT_PALETTE_QUERY = "(min-width: 768px)"
