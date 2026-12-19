// Adds a spoken-audio transcript to pending items that link to a video
// (Instagram reels/posts, TikTok, YouTube). Audio is downloaded to a local temp
// folder with yt-dlp (no login), transcribed locally with faster-whisper, then deleted.
//
//   node src/transcribe.mjs              -> pending/ items (run hourly before analyze)
//   node src/transcribe.mjs --backfill   -> already processed items: transcribe and send
//                                           them back to pending/ with update:true so the
//                                           existing knowledge file is rewritten in place
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT, RUNTIME, P, readJson, writeJson, log } from './common.mjs'

const PY = path.join(RUNTIME, '.venv', 'Scripts', 'python.exe')
const VIDEO = /instagram\.com\/(reel|reels|p|tv)\/|tiktok\.com\/|youtube\.com\/(shorts|watch)|youtu\.be\//i
const MAX_SECONDS = 15 * 60
const IG_COOKIES = path.join(RUNTIME, 'secrets', 'instagram-cookies.txt')
const backfill = process.argv.includes('--backfill')
const dir = backfill ? P.processed : P.pending

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-audio-'))
const jobs = []
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
  const file = path.join(dir, f)
  const item = readJson(file, null)
  if (!item || item.transcriptTried) continue
  const url = (item.urls || []).find(u => VIDEO.test(u))
  if (url) jobs.push({ f, file, item, url })
}
log(`Transcribe: ${jobs.length} video item(s) in ${path.basename(dir)}/`)

for (const j of jobs) {
  const out = path.join(tmp, j.item.id)
  const ytdlp = extra => spawnSync(PY, ['-m', 'yt_dlp', '--no-warnings', '--no-playlist', '-f', 'ba/b', ...extra,
    '--match-filter', `duration <? ${MAX_SECONDS}`, '-o', `${out}.%(ext)s`, j.url],
    { encoding: 'utf8', timeout: 5 * 60 * 1000 })
  let dl = ytdlp([])
  // Instagram posts that need a login: retry once with the secondary account's cookies (see carousel.mjs)
  if (!fs.readdirSync(tmp).some(n => n.startsWith(j.item.id + '.')) && fs.existsSync(IG_COOKIES) &&
      /instagram\.com/i.test(j.url) && /empty media|cookies|log(ged)?[ -]?in|available to everyone/i.test(dl.stderr || '')) {
    dl = ytdlp(['--cookies', IG_COOKIES])
  }
  const audio = fs.readdirSync(tmp).find(n => n.startsWith(j.item.id + '.'))
  if (!audio) {
    j.item.transcriptError = (dl.stderr || dl.stdout || 'download failed').trim().split('\n').pop().slice(0, 300)
  } else {
    const tr = spawnSync(PY, [path.join(ROOT, 'src', 'transcribe.py'), path.join(tmp, audio)],
      { encoding: 'utf8', timeout: 20 * 60 * 1000, env: { ...process.env, PYTHONIOENCODING: 'utf-8', WHISPER_MODELS_DIR: path.join(RUNTIME, 'models') } })
    const line = (tr.stdout || '').trim().split('\n').pop()
    try {
      const r = JSON.parse(line)
      if (r.error) j.item.transcriptError = r.error
      else { j.item.transcript = r.text || '(sem fala, só música)'; j.item.transcriptLang = r.language }
    } catch { j.item.transcriptError = (tr.stderr || 'transcription failed').slice(-300) }
    fs.rmSync(path.join(tmp, audio), { force: true })
  }
  j.item.transcriptTried = true
  log(`${j.item.id}: ${j.item.transcript ? `${j.item.transcript.length} chars (${j.item.transcriptLang})` : 'no transcript: ' + j.item.transcriptError}`)
  if (backfill && j.item.transcript && j.item.transcript !== '(sem fala, só música)') {
    j.item.update = true
    writeJson(path.join(P.pending, j.f), j.item)
    fs.rmSync(j.file)
  } else {
    writeJson(j.file, j.item)
  }
}
fs.rmSync(tmp, { recursive: true, force: true })
