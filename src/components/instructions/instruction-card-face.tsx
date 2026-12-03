import type { ReactNode } from "react"
import { CoverArt } from "./cover-art"

/**
 * Лицо карточки инструкции: обложка, название и строка под ними.
 * Одно на каталог инструкций и роадмап, чтобы обложки и вид не расходились; роадмап кладёт в `meta` значки навыков.
 */
export function InstructionCardFace({
  title,
  kit,
  coverUrl,
  meta,
  eager = false,
  priority = false,
}: {
  title: string
  kit: string
  coverUrl: string | null
  meta: ReactNode
  eager?: boolean
  priority?: boolean
}) {
  return (
    <>
      <div className="instruction-cover">
        <div className="instruction-cover-placeholder">
          <CoverArt seed={title} />
        </div>
        {coverUrl && (
          <img
            src={coverUrl}
            alt=""
            width={720}
            height={480}
            loading={eager ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            decoding="async"
            onError={(event) => {
              event.currentTarget.style.display = "none"
            }}
          />
        )}
        <span className="instruction-cover-badge">{kit === "spike" ? "SPIKE Prime" : "EV3"}</span>
      </div>
      <h2 className="instruction-card-title">{title}</h2>
      <div className="instruction-card-meta">{meta}</div>
    </>
  )
}
