// No-LLM preprocessing: for every new message, fetch cheap metadata for its
// links (tweet text, YouTube/TikTok oEmbed, og: tags, page excerpt) and write
// pending/<id>.json for the Claude analysis step.
import fs from 'node:fs'
import path from 'node:path'
import { P, readJsonl, readJson, writeJson, log } from './common.mjs'

const DONE_FILE = path.join(P.state, 'enriched-ids.json')
const done = new Set(readJson(DONE_FILE, []))
const UA_BOT = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'
const UA_PLAIN = 'whatsapp-kb/1.0 (personal bookmark indexer)'
const UA_BROWSER ='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

async function get(url, { ua = UA_BROWSER, json = false } = {}) {
  const r = await fetch(url, { headers: { 'user-agent': ua, 'accept-language': 'pt-PT,pt;q=0.9,en;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return json ? r.json() : { text: await r.text(), finalUrl: r.url }
}

const decode = s => s?.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).trim()

function meta(html, name) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, 'i')
  const tag = html.match(re)?.[0]
  return decode(tag?.match(/content=["']([^"']*)["']/i)?.[1]) || null
}

function excerpt(html, max = 4000) {
  const body = html
    .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
  return decode(body.replace(/\s+/g, ' ')).slice(0, max)
}

async function twitter(url) {
  const m = url.match(/(?:twitter|x)\.com\/([^/]+)\/status\/(\d+)/i)
  if (!m) return null
  const d = await get(`https://api.fxtwitter.com/${m[1]}/status/${m[2]}`, { json: true })
  const t = d.tweet
  return {
    kind: 'tweet', author: `${t.author?.name} (@${t.author?.screen_name})`, date: t.created_at,
    text: t.text, quote: t.quote?.text || null,
    media: (t.media?.all || []).map(x => ({ type: x.type, url: x.url, alt: x.altText || null })),
    article: t.article ? { title: t.article.title, preview: t.article.preview_text } : null,
  }
}

async function oembed(url) {
  let ep = null
  if (/youtube\.com|youtu\.be/i.test(url)) ep = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`
  else if (/tiktok\.com/i.test(url)) ep = `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`
  else if (/open\.spotify\.com/i.test(url)) ep = `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`
  if (!ep) return null
  const d = await get(ep, { json: true })
  return { kind: 'oembed', title: d.title, author: d.author_name, provider: d.provider_name }
}

async function page(url) {
  const insta = /instagram\.com|threads\.net|facebook\.com/i.test(url)
  let res
  try { res = await get(url, { ua: insta ? UA_BOT : UA_BROWSER }) }
  catch (e) { if (insta) throw e; res = await get(url, { ua: UA_PLAIN }) }
  const { text: html, finalUrl } = res
  return {
    kind: 'page', finalUrl,
    title: meta(html, 'og:title') || decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]) || null,
    description: meta(html, 'og:description') || meta(html, 'description'),
    image: meta(html, 'og:image'),
    siteName: meta(html, 'og:site_name'),
    excerpt: insta ? null : excerpt(html),
  }
}

async function enrichUrl(url) {
  const out = { url }
  for (const fn of [twitter, oembed]) {
    try { const r = await fn(url); if (r) return { ...out, ...r } } catch (e) { out[`${fn.name}Error`] = e.message }
  }
  try { return { ...out, ...(await page(url)) } } catch (e) { return { ...out, error: e.message } }
}

const all = readJsonl(P.messages).sort((a, b) => a.ts.localeCompare(b.ts))
const keyOf = u => { try { const x = new URL(u); return (x.hostname.replace(/^www\./, '') + x.pathname).replace(/\/$/, '').toLowerCase() } catch { return u } }
const seenUrls = new Set(all.filter(m => done.has(m.id)).flatMap(m => (m.urls || []).map(keyOf)))
const messages = all.filter(m => !done.has(m.id))
log(`Enriching ${messages.length} new message(s)`)
for (const m of messages) {
  const keys = (m.urls || []).map(keyOf)
  if (keys.length && keys.every(k => seenUrls.has(k)) && !m.text.replace(/https?:\/\/\S+/g, '').trim()) {
    done.add(m.id); writeJson(DONE_FILE, [...done]); continue // same link sent again, nothing new
  }
  keys.forEach(k => seenUrls.add(k))
  const links = []
  for (const u of m.urls || []) links.push(await enrichUrl(u))
  const item = { ...m, links }
  const day = m.ts.slice(0, 10)
  writeJson(path.join(P.pending, `${day}_${m.id}.json`), item)
  done.add(m.id)
  writeJson(DONE_FILE, [...done])
}
log('Enrich done')
