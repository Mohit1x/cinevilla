# Deploy the Cloudflare Worker (5 minutes)

## Step 1 — Create a free Cloudflare account
Go to https://workers.cloudflare.com and sign up. No credit card needed.

## Step 2 — Create a new Worker
- Dashboard → Workers & Pages → Create → Create Worker
- Name it `cinevilla-stream`
- Click "Deploy" (ignore the default code for now)

## Step 3 — Paste the worker code
- Click "Edit code"
- Delete everything in the editor
- Paste the contents of `cf-worker/worker.js`
- On line 8, change the domain to your actual Vercel domain:
  ```js
  const ALLOWED_ORIGIN = "https://your-actual-domain.vercel.app"
  ```
- Click "Deploy"

Your worker URL will look like:
```
https://cinevilla-stream.yourname.workers.dev
```

## Step 4 — Add the env var to Vercel
- Go to Vercel dashboard → your project → Settings → Environment Variables
- Add a new variable:
  ```
  Name:  WORKER_URL
  Value: https://cinevilla-stream.yourname.workers.dev/stream
  ```
- Click Save

## Step 5 — Redeploy on Vercel
Trigger a redeploy so the new `WORKER_URL` env var is picked up:
- Vercel dashboard → Deployments → click the three dots on the latest deployment → Redeploy

---

## How to verify it's working
Open your browser DevTools → Network tab → play a video.
- The `.m3u8` request should go to `your-domain.vercel.app/api/stream` (small, ~5KB)
- The `.ts` segment requests should go to `cinevilla-stream.yourname.workers.dev/stream` (all the heavy data)

If segments are still hitting Vercel, double-check that `WORKER_URL` is set correctly and you redeployed.

---

## Local development
No setup needed. When `WORKER_URL` is not set, everything falls back to `localhost:3000/api/stream` automatically.
