/**
 * CineVilla Stream Worker
 * Deploy this to Cloudflare Workers (free tier — unlimited bandwidth)
 * https://workers.cloudflare.com
 *
 * After deploying, set WORKER_URL in your Vercel env vars:
 *   WORKER_URL=https://cinevilla-stream.YOUR-SUBDOMAIN.workers.dev
 */

const ALLOWED_ORIGIN = "https://cinevilla.vercel.app" // change to your actual domain

export default {
  async fetch(request, env) {
    // CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "Range, Content-Type",
        },
      })
    }

    const { searchParams, pathname } = new URL(request.url)

    if (pathname !== "/stream") {
      return new Response("Not found", { status: 404 })
    }

    const targetUrl = searchParams.get("url")
    if (!targetUrl) return new Response("Missing url", { status: 400 })

    const isMovenerds = targetUrl.includes("movenerds.space")
    const range = request.headers.get("Range")

    let upstream
    try {
      upstream = await fetch(targetUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          ...(isMovenerds ? {} : {
            "Referer": "https://dulo.mov/",
            "Origin": "https://dulo.mov",
          }),
          ...(range ? { "Range": range } : {}),
        },
        redirect: "follow",
      })
    } catch {
      return new Response("Source timeout", { status: 504 })
    }

    const contentType = upstream.headers.get("content-type") ?? ""
    const isHLS = contentType.includes("mpegurl") || targetUrl.includes(".m3u8")

    const resHeaders = new Headers()
    for (const h of ["content-type", "content-length", "content-range", "accept-ranges"]) {
      const v = upstream.headers.get(h)
      if (v) resHeaders.set(h, v)
    }
    resHeaders.set("Access-Control-Allow-Origin", "*")
    resHeaders.set("Cache-Control", "no-store")

    if (isHLS) {
      const text = await upstream.text()
      // Rewrite all URLs in the manifest to go back through THIS worker
      const workerBase = new URL(request.url).origin
      const rewritten = text
        .replace(/^(https?:\/\/[^\s"]+)$/gm, m => `${workerBase}/stream?url=${encodeURIComponent(m)}`)
        .replace(/URI="(https?:\/\/[^"]+)"/g, (_, u) => `URI="${workerBase}/stream?url=${encodeURIComponent(u)}"`)
      resHeaders.set("Content-Type", "application/vnd.apple.mpegurl")
      resHeaders.delete("content-length")
      return new Response(rewritten, { status: upstream.status, headers: resHeaders })
    }

    // .ts segments — stream directly, no buffering
    return new Response(upstream.body, { status: upstream.status, headers: resHeaders })
  },
}
