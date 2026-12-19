// Downloads the images of Instagram photo posts / carousels (posts with no video to transcribe)
// with gallery-dl, using the cookies of a SECONDARY Instagram account, so the analysis can read
// the text on each slide. Without the cookies file it does nothing.
//
//   node src/carousel.mjs              -> pending/ items (run hourly after transcribe)
//   node src/carousel.mjs --backfill   -> processed/ items: download and send them back to pending/
//                                         with update:true so the knowledge file is rewritten in place
//
// Images go to <data>/inbox/media/<id>_carousel/NN.<ext>; the item gets images: [relative paths].
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT, RUNTIME, config, DATA, P, readJson, writeJson, log } from './common.mjs'

const PY = path.join(RUNTIME, '.venv', 'Scripts', 'python.exe')
const COOKIES = path.join(RUNTIME, 'secrets', 'instagram-cookies.txt')
const POST = /instagram\.com\/p\/([\w-]+)/i
const NO_VIDEO = /no video|empty media/i
const MAX_IMAGES = config.carouselMaxImages ?? 10
const MAX_POSTS = config.carouselMaxPerRun ?? 5 // be gentle with the account
const backfill = process.argv.includes('--backfill')
const dir = backfill ? P.processed : P.pending

if (!fs.existsSync(COOKIES)) { log('Carousel: no secrets/instagram-cookies.txt, skipping'); process.exit(0) }

const jobs = []
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
  const file = path.join(dir, f)
  const item = readJson(file, null)
  if (!item || item.imagesTried || !item.transcriptTried) continue // transcribe runs first
  if (!NO_VIDEO.test(item.transcriptError || '')) continue // only posts where yt-dlp found no video
  const m = (item.urls || []).map(u => u.match(POST)).find(Boolean)
  if (m) jobs.push({ f, file, item, url: `https://www.instagram.com/p/${m[1]}/` })
}
log(`Carousel: ${jobs.length} photo post(s) in ${path.basename(dir)}/, doing up to ${MAX_POSTS}`)

let authFailed = false
for (const j of jobs.slice(0, MAX_POSTS)) {
  const rel = `inbox/media/${j.item.id}_carousel`
  const out = path.join(DATA, rel)
  fs.rmSync(out, { recursive: true, force: true })
  const r = spawnSync(PY, ['-m', 'gallery_dl', '--cookies', COOKIES, '--sleep-request', '3-6',
    '--range', `1-${MAX_IMAGES}`, '--filter', "extension in ('jpg', 'jpeg', 'png', 'webp')",
    '-D', out, '-f', '{num:>02}.{extension}', j.url],
    { encoding: 'utf8', timeout: 5 * 60 * 1000, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } })
  const files = fs.existsSync(out) ? fs.readdirSync(out).filter(n => /\.(jpe?g|png|webp)$/i.test(n)).sort() : []
  const err = (r.stderr || '').trim().split('\n').filter(l => /error|warning/i.test(l)).pop() || ''
  if (/'40[13] |login|redirect|cookies? (are |have )?(expired|invalid)/i.test(err) && !files.length) {
    authFailed = true
    log(`${j.item.id}: login problem, stopping: ${err.slice(0, 200)}`)
    break // do not mark as tried; retry once the cookies are renewed
  }
  j.item.imagesTried = true
  if (files.length) {
    j.item.images = files.map(n => `${rel}/${n}`)
    delete j.item.imagesError
  } else {
    j.item.imagesError = (err || 'no images').slice(0, 300)
  }
  log(`${j.item.id}: ${files.length ? files.length + ' image(s)' : 'no images: ' + j.item.imagesError}`)
  if (backfill && files.length) {
    j.item.update = true
    writeJson(path.join(P.pending, j.f), j.item)
    fs.rmSync(j.file)
  } else {
    writeJson(j.file, j.item)
  }
}
if (authFailed) {
  fs.writeFileSync(path.join(DATA, 'ERRO-INSTAGRAM.txt'),
    `${new Date().toISOString()} O Instagram recusou os cookies da conta secundária (sessão expirada ou conta bloqueada).\n` +
    `Exporta de novo os cookies para C:\\Users\\jpbat\\whatsapp-kb\\secrets\\instagram-cookies.txt.\n`)
} else fs.rmSync(path.join(DATA, 'ERRO-INSTAGRAM.txt'), { force: true })
