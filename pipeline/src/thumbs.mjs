// Card pictures for the app: for items with no image of their own (no photo sent, no carousel), downloads
// the link's preview image (og:image, or the tweet's first photo) to inbox/media/<id>_og.<ext> and records
// it as item.ogThumb. Instagram preview URLs expire after a few days, so for those it fetches the post page
// again for a fresh URL. Each item is tried once (item.ogTried).
//   node src/thumbs.mjs              -> pending/ and processed/ items not tried yet (run after enrich)
import fs from 'node:fs'
import path from 'node:path'
import { DATA, P, readJson, writeJson, log } from './common.mjs'

const UA_BOT = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'
const UA_BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const MAX_BYTES = 3 * 1024 * 1024
const MAX_PER_RUN = 40
const TYPES = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const SKIP = /linkvertise\.com\/assets\/img\/fallback|\/favicon|logo/i // generic site images, not worth a thumbnail

async function download(url, id) {
  const r = await fetch(url, { headers: { 'user-agent': UA_BROWSER }, redirect: 'follow', signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const ext = TYPES[(r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()]
  if (!ext) throw new Error(`not an image (${r.headers.get('content-type')})`)
  const buf = Buffer.from(await r.arrayBuffer())
  if (buf.length < 1000 || buf.length > MAX_BYTES) throw new Error(`size ${buf.length}`)
  const rel = `inbox/media/${id}_og.${ext}`
  fs.writeFileSync(path.join(DATA, rel), buf)
  return rel
}

async function freshInstagramImage(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA_BOT }, signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const html = await r.text()
  const tag = html.match(/<meta[^>]+property=["']og:image["'][^>]*>/i)?.[0]
  return tag?.match(/content=["']([^"']*)["']/i)?.[1]?.replace(/&amp;/g, '&') || null
}

const hasOwnImage = it => it.media || (it.images || []).length
let done = 0
for (const dir of [P.pending, P.processed]) {
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().reverse()) {
    if (done >= MAX_PER_RUN) break
    const file = path.join(dir, f)
    const it = readJson(file, null)
    if (!it?.id || it.ogTried || hasOwnImage(it)) continue
    const links = it.links || []
    if (!links.length && !(it.urls || []).length) continue
    // enrich has not run yet for this item: wait for the next run
    if (!it.links) continue
    let url = links.map(l => l.image || (l.media || []).find(m => m.type === 'photo')?.url).find(u => u && !SKIP.test(u))
    const insta = (it.urls || []).find(u => /instagram\.com\/(p|reel|reels|tv)\//i.test(u))
    let rel = null, err = null
    for (let attempt = 0; attempt < 2 && !rel; attempt++) {
      try {
        if (attempt === 1 || !url) {
          if (!insta) break
          url = await freshInstagramImage(insta)
          if (!url) throw new Error('no og:image')
        }
        rel = await download(url, it.id)
      } catch (e) { err = e.message }
    }
    it.ogTried = true
    if (rel) { it.ogThumb = rel; delete it.ogThumbError } else it.ogThumbError = err || 'no image'
    // the analysis step may have moved the file meanwhile: write where it is now
    const target = fs.existsSync(file) ? file : path.join(dir === P.pending ? P.processed : P.pending, f)
    if (fs.existsSync(target)) writeJson(target, it)
    done++
    log(`${it.id}: ${rel || 'no thumbnail: ' + it.ogThumbError}`)
  }
}
log(`Thumbs: ${done} item(s) tried`)
