// Sends a batch of pending items to Claude Code (headless, uses the Pro plan
// quota) and moves the ones that got a knowledge file (or were skipped) to processed/.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT, config, DATA, P, readJson, writeJson, log } from './common.mjs'

const BUDGET_FILE = path.join(P.state, 'budget.json')
// Visible in the Drive folder and as a dashboard banner while the analysis is failing
const ERROR_FILE = path.join(DATA, 'ERRO-PIPELINE.txt')
const today = new Date().toISOString().slice(0, 10)
const budget = readJson(BUDGET_FILE, {})
if (budget.date !== today) { budget.date = today; budget.count = 0 }

const catFile = path.join(DATA, 'categories.md')
if (!fs.existsSync(catFile)) fs.writeFileSync(catFile, '# Categorias\n\n')
const skippedFile = path.join(P.state, 'skipped.txt')
if (!fs.existsSync(skippedFile)) fs.writeFileSync(skippedFile, '')

// ids: every id with a knowledge file or a skip line.
// withTranscript / withImages: ids whose knowledge file was (re)written using the transcript
// ("transcript: yes") or the carousel images ("images: yes"), or skipped after reading them
// ("<id> t" / "<id> i" in skipped.txt).
function knowledgeIds() {
  const ids = new Set(), withTranscript = new Set(), withImages = new Set()
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name)
      if (e.isDirectory()) walk(p)
      else if (e.name.endsWith('.md')) {
        const txt = fs.readFileSync(p, 'utf8')
        const m = txt.match(/^id:\s*(\S+)/m)
        if (m) {
          ids.add(m[1])
          if (/^transcript:\s*yes/m.test(txt)) withTranscript.add(m[1])
          if (/^images:\s*yes/m.test(txt)) withImages.add(m[1])
        }
      }
    }
  }
  walk(P.knowledge)
  for (const l of fs.readFileSync(skippedFile, 'utf8').split(/\r?\n/)) {
    const [id, flag] = l.trim().split(/\s+/)
    if (id) { ids.add(id); if (flag === 't') withTranscript.add(id); if (flag === 'i') withImages.add(id) }
  }
  return { ids, withTranscript, withImages }
}

function settle() {
  const { ids, withTranscript, withImages } = knowledgeIds()
  let moved = 0
  for (const f of fs.readdirSync(P.pending).filter(f => f.endsWith('.json'))) {
    const id = f.replace(/\.json$/, '').split('_').slice(1).join('_')
    // an update (backfill) is done once the file carries the marker of the new source it was sent back for
    const item = readJson(path.join(P.pending, f), {})
    const done = !item.update ? ids.has(id) : item.images ? withImages.has(id) : withTranscript.has(id)
    if (done) { fs.renameSync(path.join(P.pending, f), path.join(P.processed, f)); moved++ }
  }
  return moved
}

// `node src/analyze.mjs --all` ignores the daily limit (manual catch-up runs)
const limit = process.argv.includes('--all') ? Infinity : config.maxItemsPerDay
settle()
while (budget.count < limit) {
  const files = fs.readdirSync(P.pending).filter(f => f.endsWith('.json')).sort()
  if (!files.length) break
  const batch = files.slice(0, Math.min(config.batchSize, limit - budget.count))
  log(`Analysing ${batch.length} item(s) (${files.length} pending, ${budget.count}/${limit} today)`)
  const prompt = fs.readFileSync(path.join(ROOT, 'prompts', 'analyze.md'), 'utf8')
    .replace('{{FILES}}', batch.map(f => `- pending/${f}`).join('\n'))
  const r = spawnSync('claude', [
    '-p', '--strict-mcp-config', '--model', config.claudeModel,
    '--permission-mode', 'acceptEdits',
    '--allowedTools', 'Read,Write,Edit,Glob,Grep,WebFetch',
    '--output-format', 'text',
  ], { cwd: DATA, input: prompt, encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_DISABLE_ADVISOR_TOOL: '1' }, timeout: 30 * 60 * 1000, maxBuffer: 20 * 1024 * 1024 })
  if (r.stdout) console.log(r.stdout.trim())
  if (r.status !== 0) {
    const msg = `${new Date().toISOString()} claude falhou (exit ${r.status}).\n${(r.stderr || r.error?.message || '').slice(0, 2000)}\n\nSe for login expirado: corre "claude setup-token" num terminal.`
    log('claude failed:', r.status, r.stderr?.slice(0, 2000))
    fs.writeFileSync(ERROR_FILE, msg)
    break
  }
  if (fs.existsSync(ERROR_FILE)) fs.rmSync(ERROR_FILE)
  budget.count += batch.length
  writeJson(BUDGET_FILE, budget)
  const moved = settle()
  log(`Settled ${moved} item(s)`)
  // refresh the dashboard so its "mensagens por analisar" counter goes down batch by batch
  const b = spawnSync(process.execPath, [path.join(ROOT, 'src', 'build.mjs')], { encoding: 'utf8' })
  if (b.stdout) console.log(b.stdout.trim())
  if (moved === 0) {
    log('Nothing settled in this batch, stopping to avoid a loop')
    fs.writeFileSync(ERROR_FILE, `${new Date().toISOString()} o Claude correu mas não gravou nenhum item.\n${(r.stdout || '').slice(0, 2000)}`)
    break
  }
}
