import { NextResponse } from "next/server"
import { publishedPreview } from "@/lib/instructions/public-preview"
import { coverSvg } from "@/lib/instructions/cover-tone"

export const runtime = "nodejs"
export const maxDuration = 60

// Без картинки PDF отдаём цветную обложку-заглушку: ту же, что рисует каталог.
function fallbackResponse(slug: string) {
  return new NextResponse(coverSvg(slug), {
    headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=60, s-maxage=300", "X-Content-Type-Options": "nosniff" },
  })
}

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return fallbackResponse("")
  try {
    const image = await publishedPreview(slug)
    return new NextResponse(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch { return fallbackResponse(slug) }
}
