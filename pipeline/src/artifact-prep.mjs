// Helper for the Claude desktop scheduled task "Atualizar dashboard no claude.ai", which republishes
// dashboard.html as the private claude.ai artifact (the headless `claude -p` has no artifact tools).
//   node src/artifact-prep.mjs           -> prints UNCHANGED, or CHANGED <hash> <file> after copying the
//                                           dashboard (plus the claude:search meta) to publish/index.html
//   node src/artifact-prep.mjs --mark H  -> records hash H as published
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { RUNTIME, DATA, P, readJson, writeJson } from './common.mjs'

const STATE = path.join(P.state, 'artifact.json')
const state = readJson(STATE, {})
const i = process.argv.indexOf('--mark')
if (i > 0) { state.hash = process.argv[i + 1]; state.at = new Date().toISOString(); writeJson(STATE, state); console.log('MARKED'); process.exit(0) }

let html = fs.readFileSync(path.join(DATA, 'dashboard.html'), 'utf8')
// the build time changes on every build: leave it out of the hash so unchanged data is not republished
const hash = crypto.createHash('sha1').update(html.replace(/"built":"[^"]*"/, '')).digest('hex').slice(0, 16)
if (state.hash === hash) { console.log('UNCHANGED'); process.exit(0) }
if (!html.includes('name="claude:search"')) html = html.replace(/(<title>[^<]*<\/title>)/, '$1\n<meta name="claude:search" content="A personal knowledge base dashboard: saved links and notes grouped by theme, with counts, a monthly timeline, topic guides and full-text search over every item. Like a private bookmarks library or reading log with charts.">')
const out = path.join(RUNTIME, 'publish', 'index.html')
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, html)
console.log(`CHANGED ${hash} ${out}`)
