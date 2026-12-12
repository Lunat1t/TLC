import { DeckView } from "@/components/play/deck-view"
import { KnowledgeGate } from "@/components/play/knowledge-gate"

export default function PlayPage() {
  return (
    <KnowledgeGate>
      <DeckView />
    </KnowledgeGate>
  )
}
