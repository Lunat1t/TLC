import { coverSvg } from "@/lib/instructions/cover-tone"

/** Цветная обложка-заглушка; та же картинка, что отдаёт /api/instructions/[slug]/preview без PDF. */
export function CoverArt({ seed }: { seed: string; large?: boolean }) {
  return <div className="cover-art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: coverSvg(seed) }} />
}
