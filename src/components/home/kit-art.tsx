import { Ev3HubIllustration, SpikeHubIllustration } from "@/components/lab/hub-illustrations"
import type { KitId } from "@/lib/kits"
import { ArduinoBoardIllustration, VexBrainIllustration, WedoHubIllustration } from "./kit-illustrations"

const ART: Record<KitId, () => React.ReactNode> = {
  spike: SpikeHubIllustration,
  ev3: Ev3HubIllustration,
  wedo: WedoHubIllustration,
  arduino: ArduinoBoardIllustration,
  vex: VexBrainIllustration,
}

/** Плоская картинка хаба или платы набора. SPIKE и EV3 — те же, что на странице «Программы». */
export function KitArt({ kit }: { kit: KitId }) {
  const Art = ART[kit]
  return <span className="kit-art kit-image"><Art /></span>
}
