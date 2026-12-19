// Weekly digest: on Sunday from 19:00 (local time) writes digests/<YYYY-Www>.md and drops a short
// WhatsApp version in outbox/, which the listener sends. Runs from the hourly task; idempotent per week.
//   node src/digest.mjs          -> only on Sunday >= 19h, once per week
//   node src/digest.mjs --now    -> force the current week now (testing)
//   node src/digest.mjs --prev   -> force last week (Monday..Sunday)
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT, config, DATA, P, readJson, writeJson, log } from './common.mjs'

const STATE = path.join(P.state, 'digest.json')
const state = readJson(STATE, {})
const prev = process.argv.includes('--prev')
const force = process.argv.includes('--now') || prev
const now = new Date()
if (prev) { now.setDate(now.getDate() - ((now.getDay() + 6) % 7) - 1); now.setHours(23, 59, 0, 0) } // last Sunday

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / 864e5 + 1) / 7)).padStart(2, '0')}`
}
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const week = isoWeek(now)
if (!force && (now.getDay() !== 0 || now.getHours() < 19)) process.exit(0)
if (!force && state.lastWeek === week) process.exit(0)

const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7))
const from = ymd(monday), to = ymd(now)
const items = readJson(path.join(DATA, 'index.json'), []).filter(i => i.date >= from && i.date <= to)
if (!items.length) {
  log(`Digest ${week}: no items this week`)
  state.lastWeek = week; writeJson(STATE, state); process.exit(0)
}

fs.mkdirSync(path.join(DATA, 'digests'), { recursive: true })
fs.mkdirSync(path.join(DATA, 'outbox'), { recursive: true })
const outMd = `digests/${week}.md`
const outTxt = `outbox/digest-${week}.txt`
const prompt = fs.readFileSync(path.join(ROOT, 'prompts', 'digest.md'), 'utf8')
  .replaceAll('{{WEEK}}', week).replaceAll('{{FROM}}', from).replaceAll('{{TO}}', to)
  .replaceAll('{{COUNT}}', String(items.length)).replaceAll('{{OUT_MD}}', outMd).replaceAll('{{OUT_TXT}}', outTxt)
  .replace('{{FILES}}', [...items].sort((a, b) => (b.starred ? 1 : 0) - (a.starred ? 1 : 0))
    .map(i => `- ${i.file}${i.starred ? ' ⭐ (destacado com estrela)' : ''}${i.note ? ` (nota do utilizador: ${String(i.note).replace(/\s+/g, ' ').slice(0, 400)})` : ''}`).join('\n'))
log(`Digest ${week}: ${items.length} item(s)`)
const r = spawnSync('claude', ['-p', '--strict-mcp-config', '--model', config.digestModel || 'sonnet',
  '--allowedTools', `Read,Glob,Grep,Write(${outMd}),Write(${outTxt})`, '--output-format', 'text'],
  { cwd: DATA, input: prompt, encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_DISABLE_ADVISOR_TOOL: '1' }, timeout: 20 * 60 * 1000 })
if (r.status !== 0 || !fs.existsSync(path.join(DATA, outMd))) {
  log('Digest failed:', r.status, (r.stderr || r.stdout || '').slice(0, 500))
  process.exit(1)
}
if (!prev) { state.lastWeek = week; writeJson(STATE, state) }
log(`Digest written: ${outMd}${fs.existsSync(path.join(DATA, outTxt)) ? ' + WhatsApp version queued' : ''}`)
