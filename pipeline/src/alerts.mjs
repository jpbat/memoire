// Runs at the end of every pipeline run (hourly and quick). Turns problems into WhatsApp messages
// (outbox/, sent by the listener) so they are not only visible in a file or on the dashboard:
//  - a new ERRO-*.txt in the data folder (analysis failing, Instagram cookies expired...): one message
//    when it appears, one when it has been gone for RESOLVED_AFTER_H hours. The steps delete their
//    ERRO file on the next good run (analyze.mjs after one good batch, carousel.mjs whenever no Instagram
//    login fails), so a flapping problem stays one incident instead of an alert/resolved pair every hour;
//  - the long-lived Claude token (secrets/claude-token.txt, valid 1 year from when it was saved):
//    a reminder every 7 days during its last 30 days.
// Also writes state/last-run.json, which the listener's watchdog uses to notice a stuck hourly task.
import fs from 'node:fs'
import path from 'node:path'
import { RUNTIME, DATA, P, readJson, writeJson, log } from './common.mjs'

const BOT = '🤖'
const STATE = path.join(P.state, 'alerts.json')
const OUTBOX = path.join(DATA, 'outbox')
fs.mkdirSync(OUTBOX, { recursive: true })
const state = readJson(STATE, {})
state.errors ||= {}
const now = new Date()
const send = (key, text) => {
  fs.writeFileSync(path.join(OUTBOX, `alert-${key}-${now.getTime()}.txt`), `${BOT} ${text}`)
  log('Alert queued:', key)
}

// ---- ERRO-*.txt ----
const RESOLVED_AFTER_H = 3
const current = fs.readdirSync(DATA).filter(f => /^ERRO-.*\.txt$/i.test(f))
for (const f of current) {
  if (typeof state.errors[f] === 'string') state.errors[f] = { since: state.errors[f] } // old format
  if (state.errors[f]) { delete state.errors[f].goneAt; continue } // same incident, already told
  const body = fs.readFileSync(path.join(DATA, f), 'utf8').trim().slice(0, 700)
  send('erro', `⚠️ *Memórias: há um problema* (${f})\n\n${body}`)
  state.errors[f] = { since: now.toISOString() }
}
for (const f of Object.keys(state.errors)) {
  if (current.includes(f)) continue
  if (typeof state.errors[f] === 'string') state.errors[f] = { since: state.errors[f] }
  const e = state.errors[f]
  if (!e.goneAt) { e.goneAt = now.toISOString(); continue }
  if (now - new Date(e.goneAt) < RESOLVED_AFTER_H * 3600e3) continue
  send('ok', `✅ *Memórias*: resolvido (${f} desapareceu há ${RESOLVED_AFTER_H} horas).`)
  delete state.errors[f]
}

// ---- Claude token expiry ----
function tokenInfo() {
  const file = path.join(RUNTIME, 'secrets', 'claude-token.txt')
  if (!fs.existsSync(file)) return null
  const saved = fs.statSync(file).mtime
  const expires = new Date(saved.getTime() + 365 * 864e5)
  return { saved: saved.toISOString(), expires: expires.toISOString(), daysLeft: Math.floor((expires - now) / 864e5) }
}
const tok = tokenInfo()
if (tok && tok.daysLeft <= 30) {
  const lastSent = state.tokenReminder ? new Date(state.tokenReminder) : null
  if (!lastSent || now - lastSent > 7 * 864e5) {
    send('token', `🔑 *Memórias*: o token do Claude expira ${tok.daysLeft > 0 ? `daqui a ${tok.daysLeft} dias` : 'hoje ou já expirou'} (${tok.expires.slice(0, 10)}). Renova no PC: corre C:\\src\\memoire\\pipeline\\save-claude-token.ps1.`)
    state.tokenReminder = now.toISOString()
  }
} else delete state.tokenReminder

writeJson(STATE, state)
writeJson(path.join(P.state, 'last-run.json'), { at: now.toISOString(), quick: process.argv.includes('--quick') })
