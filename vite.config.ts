import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { EMPTY } from './src/empty.ts'

const FILE = resolve(import.meta.dirname, process.env.GYM_DATA || 'data/gym-data.json')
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

/** Writes sw.js, which keeps a copy of every built file so the hosted app opens offline. */
const offline: Plugin = {
  name: 'offline',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = ['./', ...readdirSync('public'), ...Object.keys(bundle).filter((f) => f !== 'index.html')]
    const hash = createHash('sha256').update(files.join())
    for (const f of readdirSync('public')) hash.update(readFileSync('public/' + f))
    hash.update(readFileSync('index.html'))
    // other sites on the same github.io address share these caches, so only touch our own
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const CACHE = 'overload-${hash.digest('hex').slice(0, 12)}'
const FILES = ${JSON.stringify(files)}
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('overload-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return
  const saved = () => caches.open(CACHE).then((c) => c.match(e.request.mode === 'navigate' ? './' : e.request))
  // saved copy first, so the page and its files are always from the same version. useUpdate.ts brings in new ones.
  e.respondWith(saved().then((r) => r || fetch(e.request)))
})
` })
  },
}

export default defineConfig({
  base: './', // works under github.io/<repo>/
  // shown in Settings, so you can tell which version a device has
  define: { __BUILD__: JSON.stringify(`${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC, ${process.env.GITHUB_SHA?.slice(0, 7) ?? 'local'}`) },
  plugins: [react(), fileStore, offline],
  server: { port: 5180, strictPort: true, watch: { ignored: ['**/data/**'] } },
})
