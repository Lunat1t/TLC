import { computeKitRoadmapState, isRoadmapCardCompleted, type RoadmapCard, type RoadmapCardProgress, type RoadmapKitId } from "./roadmap.ts"

/** Карта колоды: робот из инструкции, доступный ученику по рангу. */
export interface DeckCard {
  card: RoadmapCard
  /** Ярус карточки: римская цифра и звание. */
  tier: string
  completed: boolean
}

export interface Deck {
  cards: DeckCard[]
  /** Сколько роботов с инструкцией ещё закрыто рангом. */
  locked: number
}

/**
 * Колода ученика в одном наборе: роботы открытых по рангу ярусов, у которых есть инструкция.
 * Закрытые рангом только считаются, чтобы ученик видел, что впереди. Порядок как на роадмапе.
 */
export function buildDeck(
  kit: RoadmapKitId,
  cards: readonly RoadmapCard[],
  progress: Record<string, RoadmapCardProgress>,
  savedRank: number
): Deck {
  const state = computeKitRoadmapState(kit, cards as RoadmapCard[], progress, savedRank)
  const deck: DeckCard[] = []
  let locked = 0
  for (const tier of state.tiers) {
    for (const card of tier.cards) {
      if (!card.instructionSlug) continue
      if (!tier.unlocked) {
        locked += 1
        continue
      }
      deck.push({ card, tier: `${tier.numeral} · ${tier.rankName}`, completed: isRoadmapCardCompleted(card, progress[card.id]) })
    }
  }
  return { cards: deck, locked }
}
