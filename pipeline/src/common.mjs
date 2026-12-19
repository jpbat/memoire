import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'))
export const DATA = process.env.KB_DATA_DIR || config.dataDir
// Machine-local runtime folder, kept OUT of the repo and out of the Drive-synced data folder:
// node_modules, .venv, whisper models, the WhatsApp session (auth/), secrets/, logs/, publish/.
export const RUNTIME = process.env.KB_RUNTIME_DIR || config.runtimeDir || ROOT

export const P = {
  inbox: path.join(DATA, 'inbox'),
  messages: path.join(DATA, 'inbox', 'messages.jsonl'),
  media: path.join(DATA, 'inbox', 'media'),
  pending: path.join(DATA, 'pending'),
  processed: path.join(DATA, 'processed'),
  knowledge: path.join(DATA, 'knowledge'),
  state: path.join(DATA, 'state'),
}
for (const d of Object.values(P)) if (!path.extname(d)) fs.mkdirSync(d, { recursive: true })

export function readJsonl(file) {
  if (!fs.existsSync(file)) return []
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => {
    try { return JSON.parse(l) } catch { return null }
  }).filter(Boolean)
}

export function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return fallback }
}

export function writeJson(file, obj) {
  fs.writeFileSync(file, JSON.stringify(obj, null, 2))
}

export const log = (...a) => console.log(new Date().toISOString(), ...a)
