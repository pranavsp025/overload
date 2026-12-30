import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const FILE = resolve(import.meta.dirname, process.env.GYM_DATA || 'data/gym-data.json')
const EMPTY = {
  app: 'overload', version: 1, rev: 0,
  settings: { weight_kg: 70, calorie_goal: 2200, protein_goal: 120 },
  days: [], exercises: [], meals: [], body: [],
}

const write = (data: unknown) => {
  mkdirSync(dirname(FILE), { recursive: true })
  writeFileSync(FILE + '.tmp', JSON.stringify(data, null, 2) + '\n')
  renameSync(FILE + '.tmp', FILE) // a crash mid-write can't leave half a file
}
const read = () => {
  if (!existsSync(FILE)) write(EMPTY)
  return JSON.parse(readFileSync(FILE, 'utf8'))
}

/** GET/PUT /data: the browser can't write files, so the Vite server does it. */
async function handle(req: IncomingMessage, res: ServerResponse) {
  const send = (code: number, body: unknown) => {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(body))
  }
  try {
    if (req.method === 'GET') return send(200, read())
    if (req.method !== 'PUT') return send(405, { error: 'Use GET or PUT' })
    const chunks: Buffer[] = []
    for await (const c of req) chunks.push(c as Buffer)
    const next = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!['days', 'exercises', 'meals', 'body'].every((k) => Array.isArray(next?.[k]))) return send(400, { error: 'Not gym data' })
    // rev stops an old tab from overwriting newer data
    const rev = read().rev ?? 0
    if (next.rev !== rev) return send(409, { error: 'The file changed since it was loaded', rev })
    write({ ...next, rev: rev + 1 })
    send(200, { rev: rev + 1 })
  } catch (e) {
    send(500, { error: `${FILE}: ${(e as Error).message}` })
  }
}

const fileStore: Plugin = {
  name: 'file-store',
  configureServer: (s) => { s.middlewares.use('/data', handle) },
}

export default defineConfig({
  plugins: [react(), fileStore],
  server: { port: 5180, strictPort: true, watch: { ignored: ['**/data/**'] } },
})
