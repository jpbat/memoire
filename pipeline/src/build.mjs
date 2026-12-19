// Builds index.json + dashboard.html from knowledge/**/*.md
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, RUNTIME, DATA, P, log, readJson, readJsonl } from './common.mjs'

function parse(file) {
  const raw = fs.readFileSync(file, 'utf8')
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!m) return null
  const fm = {}
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^(\w+):\s*(.*)$/)
    if (!kv) continue
    let v = kv[2].trim()
    if (v.startsWith('[')) v = v.slice(1, -1).split(',').map(s => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
    else v = v.replace(/^["']|["']$/g, '')
    fm[kv[1]] = v
  }
  const body = m[2]
  const section = name => body.match(new RegExp(`## ${name}\\s*\\n([\\s\\S]*?)(?=\\n## |$)`))?.[1]?.trim() || ''
  return {
    ...fm,
    tags: Array.isArray(fm.tags) ? fm.tags : [],
    file: path.relative(DATA, file).replace(/\\/g, '/'),
    summary: section('Resumo'),
    knowledge: section('Conhecimento'),
  }
}

const items = []
const walk = d => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p)
    else if (e.name.endsWith('.md')) { const it = parse(p); if (it) items.push(it) }
  }
}
walk(P.knowledge)

// When each item was saved (for "Novo" in the app) and a picture for its card: the image sent on WhatsApp,
// else the first carousel image, else the link's preview image (thumbs.mjs), else WhatsApp's link-preview
// thumbnail, else the YouTube thumbnail.
// Local pictures are referenced as inbox/media/... (relative to dashboard.html; serve.py serves only those).
const raw = new Map()
for (const m of readJsonl(P.messages)) raw.set(m.id, { ...m })
for (const dir of [P.processed, P.pending]) for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
  const it = readJson(path.join(dir, f), null)
  if (it?.id) raw.set(it.id, { ...raw.get(it.id), ...it })
}
const exists = rel => rel && /^inbox\/media\/[\w-]+(\/[\w-]+)?\.(jpe?g|png|webp)$/i.test(rel) && fs.existsSync(path.join(DATA, rel))
const ytId = u => String(u || '').match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})/)?.[1]
for (const i of items) {
  const r = raw.get(i.id) || {}
  if (r.ts) i.ts = r.ts
  const local = [r.media, ...(r.images || []), r.ogThumb, r.thumb].find(exists)
  if (local) i.thumb = local
  else if (ytId(i.source)) i.thumb = `https://i.ytimg.com/vi/${ytId(i.source)}/mqdefault.jpg`
}
items.sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.ts || '').localeCompare(String(a.ts || '')))

// Edits made in the app (serve.py -> state/edits.json): {id: {category?, topic?, note?}}. The dashboard gets the
// raw items plus the edits (so an edit can be undone); index.json (guides, digest, Claude) gets them applied.
const edits = readJson(path.join(P.state, 'edits.json'), {})
const starred = readJson(path.join(P.state, 'starred.json'), {})
const indexItems = items.map(i => {
  const e = edits[i.id] || {}
  return { ...i, ...(e.category ? { category: e.category } : {}), ...(e.topic ? { topic: e.topic } : {}), ...(e.note ? { note: e.note } : {}), ...(starred[i.id] ? { starred: true } : {}) }
})
const indexJson = JSON.stringify(indexItems, null, 1)
const guidesDir = path.join(DATA, 'guides')
const guides = {}
if (fs.existsSync(guidesDir)) for (const f of fs.readdirSync(guidesDir).filter(f => f.endsWith('.md'))) {
  const raw = fs.readFileSync(path.join(guidesDir, f), 'utf8')
  const topic = raw.match(/^topic:\s*(.+)$/m)?.[1]?.trim()
  if (topic) guides[topic] = { file: `guides/${f}`, md: raw.replace(/^---[\s\S]*?---\r?\n/, '') }
}
const guidesJson = JSON.stringify(guides)
const pending = fs.readdirSync(P.pending).filter(f => f.endsWith('.json')).length
// Messages still to analyse = saved by the listener but not yet enriched (fresh) + waiting in pending/
const enrichedIds = new Set(readJson(path.join(P.state, 'enriched-ids.json'), []))
const fresh = readJsonl(P.messages).filter(m => !enrichedIds.has(m.id)).length
const backlog = { total: fresh + pending, fresh, pending }
const errFile = path.join(DATA, 'ERRO-PIPELINE.txt')
const error = fs.existsSync(errFile) ? fs.readFileSync(errFile, 'utf8').split(/\r?\n/)[0] : null
// Cards archived in the web app (serve.py writes state/archived.json); baked in so static copies hide them too
const archivedJson = JSON.stringify(readJson(path.join(P.state, 'archived.json'), {}))
const starredJson = JSON.stringify(starred)
const editsJson = JSON.stringify(edits)
// Long-lived Claude token: valid 1 year from when save-claude-token.ps1 wrote it
const tokFile = path.join(RUNTIME, 'secrets', 'claude-token.txt')
const tokenExpires = fs.existsSync(tokFile) ? new Date(fs.statSync(tokFile).mtimeMs + 365 * 864e5).toISOString().slice(0, 10) : null
const tplMtime = fs.statSync(path.join(ROOT, 'src', 'dashboard.template.html')).mtimeMs
const fingerprint = `${indexJson.length}:${pending}:${fresh}:${error}:${tplMtime}:${(indexJson + guidesJson).split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0)}:${guidesJson.length}:${archivedJson}:${starredJson}:${editsJson}:${tokenExpires}`
const fpFile = path.join(P.state, 'build-fingerprint.txt')
if (!process.argv.includes('--force') && fs.existsSync(fpFile) && fs.readFileSync(fpFile, 'utf8') === fingerprint) {
  log('Nothing changed, dashboard not rebuilt')
  process.exit(0)
}
fs.writeFileSync(fpFile, fingerprint)
fs.writeFileSync(path.join(DATA, 'index.json'), indexJson)
const meta = { built: new Date().toISOString(), pending, backlog, error, tokenExpires }
const tpl = fs.readFileSync(path.join(ROOT, 'src', 'dashboard.template.html'), 'utf8')
const html = tpl
  .replace('/*__DATA__*/null', JSON.stringify(items).replace(/</g, '\\u003c'))
  .replace('/*__EDITS__*/null', editsJson.replace(/</g, '\\u003c'))
  .replace('/*__META__*/null', JSON.stringify(meta))
  .replace('/*__GUIDES__*/null', guidesJson.replace(/</g, '\\u003c'))
  .replace('/*__ARCHIVED__*/null', archivedJson.replace(/</g, '\\u003c'))
  .replace('/*__STARRED__*/null', starredJson.replace(/</g, '\\u003c'))
fs.writeFileSync(path.join(DATA, 'dashboard.html'), html)
log(`Built dashboard with ${items.length} item(s), ${backlog.total} still to analyse (${fresh} new, ${pending} pending)`)
