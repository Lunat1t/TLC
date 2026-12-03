export type PlanId = "solo" | "school_mini" | "school_pro"

export interface BillingPlan {
  id: PlanId
  name: string
  badge: string
  tagline: string
  amountKzt: number
  periodLabel: string
  subjectType: "user" | "org"
  teacherLimit: number
  studentLimit: number
  supportsGroups: boolean
  supportsSoloCheck: boolean
  features: readonly string[]
}

export const BILLING_PLANS: readonly BillingPlan[] = [
  {
    id: "solo",
    name: "Solo",
    badge: "Для ученика",
    tagline: "Самостоятельный путь по роадмапу и инструкциям",
    amountKzt: 3900,
    periodLabel: "в месяц",
    subjectType: "user",
    teacherLimit: 0,
    studentLimit: 1,
    supportsGroups: false,
    supportsSoloCheck: true,
    features: [
      "Доступ к роадмапу EV3, VEX и SPIKE Prime",
      "Полный каталог и PDF-инструкции по рангу",
      "Самопроверка карточек (Solo) для роста ранга",
    ],
  },
  {
    id: "school_mini",
    name: "Plus",
    badge: "Для кружка",
    tagline: "1 учитель, до 10 учеников, инвайты и журнал прогресса",
    amountKzt: 10000,
    periodLabel: "в месяц",
    subjectType: "org",
    teacherLimit: 1,
    studentLimit: 10,
    supportsGroups: false,
    supportsSoloCheck: false,
    features: [
      "1 учитель + до 10 учеников в школе",
      "Коды-приглашения и QR-ссылки для класса",
      "Настройка роадмапа и подтверждение навыков учеников",
    ],
  },
  {
    id: "school_pro",
    name: "Pro",
    badge: "Для школы",
    tagline: "До 5 учителей, 50 учеников и отдельные группы классов",
    amountKzt: 20000,
    periodLabel: "в месяц",
    subjectType: "org",
    teacherLimit: 5,
    studentLimit: 50,
    supportsGroups: true,
    supportsSoloCheck: false,
    features: [
      "До 5 учителей и до 50 учеников",
      "Учебные группы и распределение учителей по классам",
      "Отдельные инвайты для учеников и преподавателей",
    ],
  },
] as const

/**
 * Тарифы, которые можно купить. Solo снят с продажи: его заменяет Free. Id остаётся в BILLING_PLANS, чтобы
 * вебхук и права уже оформленных подписок работали.
 */
export const SALE_PLANS: readonly BillingPlan[] = BILLING_PLANS.filter((plan) => plan.id !== "solo")

/** Тариф, который можно оформить сейчас; снятый с продажи Solo не возвращается. */
export function getSalePlanById(id: unknown): BillingPlan | null {
  return SALE_PLANS.find((plan) => plan.id === id) ?? null
}

/**
 * Бесплатный доступ без подписки: редактор и каталог инструкций (названия, номера, обложки) для вошедших в
 * аккаунт. Читать и скачивать PDF, открывать роадмап нельзя. Не входит в BILLING_PLANS: подписки на Free нет,
 * это состояние аккаунта без неё. Гости каталог не видят, их программы на сервере не хранятся.
 */
export const FREE_PLAN = {
  name: "Free",
  badge: "Для ученика",
  tagline: "Редактор и каталог инструкций без оплаты",
  amountKzt: 0,
  periodLabel: "навсегда",
  features: [
    "Редактор блоков для SPIKE Prime и EV3",
    "Каталог всех инструкций: названия, номера и обложки",
    "Без чтения и скачивания PDF-инструкций и без роадмапа",
  ],
} as const

export function isPlanId(value: unknown): value is PlanId {
  return value === "solo" || value === "school_mini" || value === "school_pro"
}

export function getPlanById(planId: unknown): BillingPlan | null {
  if (!isPlanId(planId)) return null
  return BILLING_PLANS.find((plan) => plan.id === planId) ?? null
}

export function formatKzt(amount: number): string {
  return `${new Intl.NumberFormat("ru-RU").format(Math.round(amount))} ₸`
}

export function canRolePurchasePlan(
  role: string | null | undefined,
  plan: BillingPlan
): { allowed: true } | { allowed: false; code: string; message: string } {
  if (role === "parent") {
    return {
      allowed: false,
      code: "forbidden",
      message: "Подписка оформляется на аккаунт ученика или учителя.",
    }
  }
  if (plan.subjectType === "user" && role === "teacher") {
    return {
      allowed: false,
      code: "teacher_needs_school_plan",
      message: "Для учителя выберите тариф Plus или Pro.",
    }
  }
  if (plan.subjectType === "org" && role === "student") {
    return {
      allowed: false,
      code: "student_cannot_buy_school_plan",
      message: "Школьный тариф оформляется на аккаунт учителя.",
    }
  }
  return { allowed: true }
}
