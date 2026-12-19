// Connects to WhatsApp as a linked device, saves ONLY messages from the
// self-chat ("Me" / "Message yourself") to inbox/messages.jsonl, then exits
// once things go quiet.
//
// First run (linking):  node src/ingest.mjs --pair 351XXXXXXXXX
// One-shot run:          node src/ingest.mjs            (exits when idle)
// Always-on:             node src/ingest.mjs --daemon   (never exits; used by the logon task)
//
// In daemon mode it also:
//  - answers questions: a live self-chat message starting with "?" is answered from the
//    knowledge base (claude -p, read-only, knowledge/ + guides/ only) and the reply is sent back;
//  - sends every file dropped in <data>/outbox/*.txt (e.g. the weekly digest), then moves it to outbox/sent/.
// Bot messages start with BOT and are never saved as knowledge, nor are "?" questions.
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { ROOT, RUNTIME, config, DATA, P, readJsonl, readJson, writeJson, log } from './common.mjs'

// The code lives in the repo (C:\src\memoire\pipeline) but node_modules stays in the runtime folder
// (C:\Users\jpbat\whatsapp-kb), out of the Drive-synced folder: load the packages from there.
const requireRuntime = createRequire(path.join(RUNTIME, 'package.json'))
const load = name => import(pathToFileURL(requireRuntime.resolve(name)).href)
const { default: pino } = await load('pino')
const { default: QRCode } = await load('qrcode')
const baileys = await load('baileys')
const makeWASocket = baileys.default?.default || baileys.default || baileys.makeWASocket
const {
  useMultiFileAuthState, DisconnectReason, downloadMediaMessage,
  normalizeMessageContent, jidNormalizedUser, Browsers, fetchLatestBaileysVersion,
} = baileys

const args = process.argv.slice(2)
const pairIdx = args.indexOf('--pair')
const pairNumber = pairIdx >= 0 ? String(args[pairIdx + 1] || '').replace(/\D/g, '') : null
const daemon = args.includes('--daemon')
const AUTH_DIR = path.join(RUNTIME, 'auth')
// Only the self-chat matters: groups, status, broadcasts and channels are ignored before decryption
// (they only filled the log with "no sender key record" errors).
const ignoreJid = jid => /@(g\.us|broadcast|newsletter)$/.test(String(jid || ''))
const logger = pino({ level: 'error' })
let retryDelay = 2000
process.on('unhandledRejection', e => log('unhandledRejection:', e?.message || e))

const seen = new Set(readJsonl(P.messages).map(m => m.id))
const BOT = '🤖'
const SENT_FILE = path.join(P.state, 'sent-ids.json')
const sentIds = new Set(readJson(SENT_FILE, []))
const ANSWERED_FILE = path.join(P.state, 'answered-ids.json')
const answered = new Set(readJson(ANSWERED_FILE, []))
const OUTBOX = path.join(DATA, 'outbox')
const isBotOrQuery = t => t.startsWith(BOT) || t.trimStart().startsWith('?')
let saved = 0
let lastActivity = Date.now()
const startedAt = Date.now()
const touch = () => { lastActivity = Date.now() }

function ownJids(sock) {
  const s = new Set()
  for (const j of [sock.user?.id, sock.user?.lid, sock.authState?.creds?.me?.id, sock.authState?.creds?.me?.lid]) {
    if (j) s.add(jidNormalizedUser(j))
  }
  return s
}

function tsOf(msg) {
  const t = msg.messageTimestamp
  const n = typeof t === 'object' && t !== null ? Number(t.low ?? t) : Number(t)
  return n ? new Date(n * 1000).toISOString() : new Date().toISOString()
}

function extract(msg) {
  const c = normalizeMessageContent(msg.message)
  if (!c) return null
  if (c.protocolMessage || c.reactionMessage || c.senderKeyDistributionMessage && Object.keys(c).length === 1) return null
  const out = { type: 'text', text: '' }
  if (c.conversation) out.text = c.conversation
  else if (c.extendedTextMessage) {
    const e = c.extendedTextMessage
    out.text = e.text || ''
    if (e.matchedText || e.title || e.description) {
      out.preview = { url: e.matchedText || e.canonicalUrl || null, title: e.title || null, description: e.description || null }
    }
    if (e.jpegThumbnail?.length) out._thumb = Buffer.from(e.jpegThumbnail)
  } else if (c.imageMessage) {
    out.type = 'image'; out.text = c.imageMessage.caption || ''
    if (c.imageMessage.jpegThumbnail?.length) out._thumb = Buffer.from(c.imageMessage.jpegThumbnail)
  }
  else if (c.videoMessage) { out.type = 'video'; out.text = c.videoMessage.caption || '' }
  else if (c.documentMessage) { out.type = 'document'; out.text = c.documentMessage.caption || ''; out.fileName = c.documentMessage.fileName }
  else if (c.documentWithCaptionMessage) {
    const d = c.documentWithCaptionMessage.message?.documentMessage
    out.type = 'document'; out.text = d?.caption || ''; out.fileName = d?.fileName
  } else if (c.locationMessage) {
    out.type = 'location'
    const l = c.locationMessage
    out.text = [l.name, l.address, `https://maps.google.com/?q=${l.degreesLatitude},${l.degreesLongitude}`].filter(Boolean).join(' — ')
  } else return null
  out.urls = [...new Set((out.text.match(/https?:\/\/[^\s<>"']+/g) || []).map(u => u.replace(/[),.;!?]+$/, '')))]
  return out
}

async function handle(sock, messages, source) {
  const mine = ownJids(sock)
  for (const msg of messages) {
    const jid = msg.key?.remoteJid && jidNormalizedUser(msg.key.remoteJid)
    const alt = msg.key?.remoteJidAlt && jidNormalizedUser(msg.key.remoteJidAlt)
    if (!jid || !(mine.has(jid) || (alt && mine.has(alt)))) continue
    const id = msg.key.id
    if (!id || seen.has(id) || sentIds.has(id)) continue
    const data = extract(msg)
    if (!data) continue
    if (isBotOrQuery(data.text)) continue // bot replies/digests and "?" questions are not knowledge
    touch()
    const { _thumb, ...rest } = data
    const rec = { id, ts: tsOf(msg), source, ...rest }
    if (_thumb) {
      const file = `${id}_thumb.jpg`
      fs.writeFileSync(path.join(P.media, file), _thumb)
      rec.thumb = `inbox/media/${file}`
    }
    if (config.downloadImages && data.type === 'image') {
      try {
        const buf = await downloadMediaMessage(msg, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage })
        const file = `${id}.jpg`
        fs.writeFileSync(path.join(P.media, file), buf)
        rec.media = `inbox/media/${file}`
      } catch (e) {
        rec.mediaError = String(e?.message || e)
      }
    }
    seen.add(id)
    fs.appendFileSync(P.messages, JSON.stringify(rec) + '\n')
    saved++
    if (daemon) { log(`Saved ${rec.type} ${id}`); scheduleQuickRun() }
  }
}

// ---------- analyse new items right away (instead of waiting for the hourly task) ----------
// Waits config.quickRunDelaySeconds after the last new item (so several shares go in one run), then runs
// run-hourly.ps1 -Quick (enrich, transcribe, carousel, analyze, dashboard; guides and digest stay hourly).
// The script holds a lock: exit 5 means the hourly run is busy, so try again later. Items saved while a
// quick run is going trigger another one when it ends.
let quickTimer = null, quickRunning = false, quickAgain = false
function scheduleQuickRun(delay = (config.quickRunDelaySeconds ?? 90) * 1000) {
  if (config.quickRun === false) return
  if (quickRunning) { quickAgain = true; return }
  clearTimeout(quickTimer)
  quickTimer = setTimeout(startQuickRun, delay)
}
function startQuickRun() {
  quickRunning = true; quickAgain = false
  log('Quick run started')
  const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
    path.join(ROOT, 'run-hourly.ps1'), '-Quick'], { cwd: ROOT, windowsHide: true, stdio: 'ignore' })
  const done = code => {
    quickRunning = false
    log(`Quick run finished (exit ${code})`)
    if (code === 5) scheduleQuickRun(2 * 60 * 1000) // busy: the hourly run is going
    else if (quickAgain) scheduleQuickRun()
  }
  child.on('error', e => done(e.message))
  child.on('close', done)
}

async function connect() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR)
  if (!state.creds.registered && !pairNumber) {
    log('Not linked yet. Run: node src/ingest.mjs --pair <your number with country code>')
    process.exit(2)
  }
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }))
  const sock = makeWASocket({
    auth: state, logger, version,
    browser: Browsers.windows('Chrome'),
    syncFullHistory: true,
    markOnlineOnConnect: false,
    shouldIgnoreJid: ignoreJid,
  })
  sock.ev.on('creds.update', saveCreds)
  let pairRequested = false

  sock.ev.on('connection.update', async (u) => {
    if (u.qr) {
      await QRCode.toFile(path.join(RUNTIME, 'qr.png'), u.qr).catch(() => {})
      if (pairNumber && !pairRequested && !state.creds.registered) {
        pairRequested = true
        try {
          const code = await sock.requestPairingCode(pairNumber)
          log(`PAIRING CODE: ${code}`)
          log('WhatsApp > Dispositivos ligados > Ligar um dispositivo > Ligar com número de telefone')
        } catch (e) { log('Pairing code request failed:', e?.message) }
      }
    }
    if (u.connection === 'open') { log('Connected as', sock.user?.id); touch(); retryDelay = 2000 }
    if (u.connection === 'close') {
      const code = u.lastDisconnect?.error?.output?.statusCode
      if (code === DisconnectReason.loggedOut) {
        log('Logged out by WhatsApp. Delete the auth folder and pair again.')
        process.exit(3)
      }
      log('Connection closed (code', code, `), reconnecting in ${retryDelay / 1000}s...`)
      setTimeout(() => connect().then(s => { current = s }).catch(e => log('reconnect failed:', e?.message)), retryDelay)
      retryDelay = Math.min(retryDelay * 2, 5 * 60 * 1000)
    }
  })
  sock.ev.on('messaging-history.set', ({ messages }) => { touch(); handle(sock, messages || [], 'history') })
  sock.ev.on('messages.upsert', ({ messages, type }) => {
    touch()
    handle(sock, messages || [], 'live')
    // config.answerQuestions: false turns off "?" answers ("?" messages are still kept out of the knowledge base)
    if (daemon && type === 'notify' && config.answerQuestions !== false) for (const m of messages || []) maybeQuestion(sock, m)
  })
  return sock
}

let current = await connect()
const timer = daemon ? null : setInterval(() => {
  const idle = (Date.now() - lastActivity) / 1000
  const total = (Date.now() - startedAt) / 1000
  const linked = current?.authState?.creds?.registered
  const idleLimit = pairNumber ? 120 : config.idleSecondsBeforeExit // history sync after linking is slow
  if ((linked && idle > idleLimit) || total > config.maxRunSeconds) {
    clearInterval(timer)
    log(`Done. Saved ${saved} new self-chat message(s).`)
    try { current?.end(undefined) } catch {}
    setTimeout(() => process.exit(0), 1500)
  }
}, 5000)

// ---------- daemon extras: questions + outbox ----------
function selfJid(sock) { return jidNormalizedUser(sock.user?.id) }
function isConnected(sock) { return !!sock?.user && sock.ws?.isOpen !== false }

async function send(sock, text) {
  const res = await sock.sendMessage(selfJid(sock), { text })
  if (res?.key?.id) { sentIds.add(res.key.id); seen.add(res.key.id); writeJson(SENT_FILE, [...sentIds].slice(-5000)) }
}

const answerTimes = []
let answering = Promise.resolve()
function maybeQuestion(sock, msg) {
  const mine = ownJids(sock)
  const jid = msg.key?.remoteJid && jidNormalizedUser(msg.key.remoteJid)
  const alt = msg.key?.remoteJidAlt && jidNormalizedUser(msg.key.remoteJidAlt)
  if (!jid || !(mine.has(jid) || (alt && mine.has(alt)))) return
  const id = msg.key.id
  if (!id || answered.has(id) || sentIds.has(id)) return
  const c = normalizeMessageContent(msg.message)
  const text = (c?.conversation || c?.extendedTextMessage?.text || '').trim()
  if (!text.startsWith('?') || text.length < 3) return
  if (Date.now() - new Date(tsOf(msg)).getTime() > 5 * 60 * 1000) return // only fresh questions, never replays
  answered.add(id); writeJson(ANSWERED_FILE, [...answered].slice(-2000))
  const now = Date.now()
  while (answerTimes.length && now - answerTimes[0] > 3600e3) answerTimes.shift()
  if (answerTimes.length >= (config.maxAnswersPerHour ?? 15)) {
    answering = answering.then(() => send(current, BOT + ' Limite de perguntas por hora atingido. Tenta daqui a pouco.')).catch(() => {})
    return
  }
  answerTimes.push(now)
  const question = text.slice(1).trim()
  log('Question:', question.slice(0, 120))
  answering = answering.then(async () => {
    let reply
    try { reply = await askClaude(question) } catch (e) { log('answer failed:', e.message); reply = null }
    const body = reply ? `${BOT} ${reply}`.slice(0, 3800) : `${BOT} Não consegui responder agora (erro na análise). Tenta mais tarde.`
    await send(current, body)
    log('Answered', id)
  }).catch(e => log('send failed:', e?.message))
}

function askClaude(question) {
  const prompt = fs.readFileSync(path.join(ROOT, 'prompts', 'answer.md'), 'utf8').replace('{{QUESTION}}', question)
  return new Promise((resolve, reject) => {
    const child = spawn('claude', ['-p', '--strict-mcp-config', '--model', config.answerModel || 'sonnet',
      '--add-dir', path.join(DATA, 'guides'),
      '--allowedTools', 'Read,Grep,Glob', '--output-format', 'text'],
      { cwd: P.knowledge, env: { ...process.env, CLAUDE_CODE_DISABLE_ADVISOR_TOOL: '1' }, windowsHide: true })
    let out = '', err = ''
    const timer = setTimeout(() => { child.kill(); reject(new Error('timeout')) }, 4 * 60 * 1000)
    child.stdout.on('data', d => { out += d })
    child.stderr.on('data', d => { err += d })
    child.on('error', e => { clearTimeout(timer); reject(e) })
    child.on('close', code => {
      clearTimeout(timer)
      const text = out.trim()
      code === 0 && text ? resolve(text) : reject(new Error(`exit ${code}: ${err.slice(0, 300)}`))
    })
    child.stdin.end(prompt)
  })
}

// Watchdog: alerts.mjs (end of every hourly/quick run) writes state/last-run.json. If no run finished in
// 3 hours the hourly task is stuck or off: say so on WhatsApp once, and again when it comes back.
if (daemon) {
  const LAST_RUN = path.join(P.state, 'last-run.json')
  const WATCH = path.join(P.state, 'watchdog.json')
  setInterval(() => {
    const last = readJson(LAST_RUN, null)
    if (!last?.at) return
    const w = readJson(WATCH, {})
    const late = Date.now() - new Date(last.at).getTime() > 3 * 3600e3
    if (late && !w.alerted) {
      fs.writeFileSync(path.join(OUTBOX, `alert-watchdog-${Date.now()}.txt`),
        `${BOT} ⚠️ *Memórias*: o pipeline não corre há mais de 3 horas (última execução ${new Date(last.at).toLocaleString('pt-PT')}). Vê a tarefa "WhatsApp KB hourly" no PC.`)
      writeJson(WATCH, { alerted: new Date().toISOString() })
    } else if (!late && w.alerted) {
      fs.writeFileSync(path.join(OUTBOX, `alert-watchdog-${Date.now()}.txt`), `${BOT} ✅ *Memórias*: o pipeline voltou a correr.`)
      writeJson(WATCH, {})
    }
  }, 15 * 60 * 1000)
}

if (daemon) {
  fs.mkdirSync(path.join(OUTBOX, 'sent'), { recursive: true })
  let flushing = false
  setInterval(async () => {
    if (flushing || !isConnected(current)) return
    flushing = true
    try {
      for (const f of fs.readdirSync(OUTBOX).filter(f => f.endsWith('.txt')).sort()) {
        const file = path.join(OUTBOX, f)
        let text = fs.readFileSync(file, 'utf8').trim()
        if (!text) { fs.renameSync(file, path.join(OUTBOX, 'sent', f)); continue }
        if (!text.startsWith(BOT)) text = `${BOT} ${text}`
        await send(current, text.slice(0, 3800))
        fs.renameSync(file, path.join(OUTBOX, 'sent', f))
        log('Outbox sent', f)
      }
    } catch (e) { log('outbox failed (will retry):', e?.message) }
    flushing = false
  }, 30 * 1000)
}
