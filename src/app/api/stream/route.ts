import { NextRequest, NextResponse } from "next/server"

// Only used for .m3u8 manifest rewriting — actual video segments go through Cloudflare Worker
const WORKER_URL = process.env.WORKER_URL ?? ""

export const runtime = "nodejs"

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url")
  if (!url) return new NextResponse("Missing url", { status: 400 })

  // Only .m3u8 manifests should hit this route now
  // .ts segments are rewritten to go directly to the Cloudflare Worker
  const isMovenerds = url.includes("movenerds.space")

  const range = req.headers.get("range")

  let upstream: Response
  try {
    upstream = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        ...(isMovenerds ? {} : {
          "Referer": "https://dulo.mov/",
          "Origin": "https://dulo.mov",
        }),
        ...(range ? { "Range": range } : {}),
      },
      redirect: "follow",
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    return new NextResponse("Source timeout", { status: 504 })
  }

  const contentType = upstream.headers.get("content-type") ?? ""
  const isHLS = contentType.includes("mpegurl") || url.includes(".m3u8")

  if (!isHLS) {
    // No WORKER_URL set (local dev) — proxy the segment directly
    const resHeaders = new Headers()
    for (const h of ["content-type", "content-length", "content-range", "accept-ranges"]) {
      const v = upstream.headers.get(h)
      if (v) resHeaders.set(h, v)
    }
    resHeaders.set("Access-Control-Allow-Origin", "*")
    resHeaders.set("Cache-Control", "no-store")
    return new NextResponse(upstream.body, { status: upstream.status, headers: resHeaders })
  }

  const text = await upstream.text()

  // In prod: rewrite segment URLs to Cloudflare Worker (zero Vercel bandwidth)
  // In local dev: rewrite to self (localhost) so video still works
  const workerBase = WORKER_URL || req.nextUrl.origin + "/api/stream"
  const rewritten = text
    .replace(/^(https?:\/\/[^\s"]+)$/gm, m => `${workerBase}?url=${encodeURIComponent(m)}`)
    .replace(/URI="(https?:\/\/[^"]+)"/g, (_, u) => `URI="${workerBase}?url=${encodeURIComponent(u)}"`)

  return new NextResponse(rewritten, {
    status: upstream.status,
    headers: {
      "Content-Type": "application/vnd.apple.mpegurl",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
    },
  })
}
