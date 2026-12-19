// Writes guides/<topic>.md: one consolidated guide per topic with enough items.
// A guide is regenerated only when its topic's set of items (or their contents) changes.
// Reads index.json, so run it after build.mjs (and run build.mjs again afterwards).
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { ROOT, config, DATA, P, readJson, writeJson, log } from './common.mjs'

const GUIDES = path.join(DATA, 'guides')
fs.mkdirSync(GUIDES, { recursive: true })
const STATE = path.join(P.state, 'guides.json')
const state = readJson(STATE, {})
const MIN = config.guideMinItems ?? 3
const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)

const items = readJson(path.join(DATA, 'index.json'), [])
const byTopic = new Map()
for (const i of items) if (i.topic) byTopic.set(i.topic, [...(byTopic.get(i.topic) || []), i])

// Starred items first and marked, with the user's own note (from the app) next to the file
const fileList = list => [...list].sort((a, b) => (b.starred ? 1 : 0) - (a.starred ? 1 : 0))
  .map(i => `- ${i.file}${i.starred ? ' ⭐ (destacado com estrela)' : ''}${i.note ? ` (nota do utilizador: ${String(i.note).replace(/\s+/g, ' ').slice(0, 400)})` : ''}`).join('\n')

for (const [topic, list] of [...byTopic].sort((a, b) => b[1].length - a[1].length)) {
  if (list.length < MIN) continue
  const fp = crypto.createHash('sha1')
  // stars and the user's own notes count too: they change what the guide should highlight
  for (const i of [...list].sort((a, b) => a.id.localeCompare(b.id))) fp.update(i.id + (i.starred ? '*' : '') + (i.note || '') + fs.readFileSync(path.join(DATA, i.file)))
  const hash = fp.digest('hex')
  const out = `guides/${slug(topic)}.md`
  if (state[topic] === hash && fs.existsSync(path.join(DATA, out))) continue

  const cats = Object.entries(list.reduce((m, i) => (m[i.category] = (m[i.category] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1])
  const prompt = fs.readFileSync(path.join(ROOT, 'prompts', 'guide.md'), 'utf8')
    .replaceAll('{{TOPIC}}', topic).replaceAll('{{OUT}}', out).replaceAll('{{COUNT}}', String(list.length))
    .replaceAll('{{CATEGORY}}', cats[0][0]).replaceAll('{{DATE}}', new Date().toISOString().slice(0, 10))
    .replace('{{FILES}}', fileList(list))
  log(`Guide: ${topic} (${list.length} items) -> ${out}`)
  const r = spawnSync('claude', [
    '-p', '--strict-mcp-config', '--model', config.guideModel || 'sonnet',
    '--allowedTools', `Read,Glob,Grep,Write(${out}),Edit(${out})`,
    '--output-format', 'text',
  ], { cwd: DATA, input: prompt, encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_DISABLE_ADVISOR_TOOL: '1' }, timeout: 20 * 60 * 1000, maxBuffer: 20 * 1024 * 1024 })
  if (r.status !== 0 || !fs.existsSync(path.join(DATA, out))) {
    log(`Guide failed for ${topic}:`, r.status, (r.stderr || r.stdout || '').slice(0, 500))
    continue
  }
  state[topic] = hash
  writeJson(STATE, state)
}
log('Guides done')
