import type { ReactNode } from "react"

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
        <div className="instruction-cover-placeholder" aria-hidden="true">
          <span className="instruction-cover-placeholder-icon">◈</span>
          <span>{kit === "spike" ? "SPIKE Prime" : "LEGO EV3"}</span>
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
      </div>
      <h2 className="instruction-card-title">{title}</h2>
      <div className="instruction-card-meta">{meta}</div>
    </>
  )
}
