// Reads and writes the log as one JSON file in a private GitHub repo.
export const FILE = 'gym-data.json'
export interface Remote { sha: string; text: string }
interface Login { repo: string; token: string }

async function call(c: Login, path: string, init: RequestInit = {}) {
  let r: Response
  try {
    r = await fetch(`https://api.github.com/repos/${c.repo}${path}`, {
      ...init, cache: 'no-store', headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    })
  } catch { throw new Offline() }
  if (r.status === 401) throw new Error('GitHub refused the token. It may have expired or been deleted, so connect again with a new one.')
  if (r.status === 429 || (r.status === 403 && r.headers.get('X-RateLimit-Remaining') === '0')) throw new Error('GitHub is limiting requests. It will try again shortly.')
  if (r.status === 403) throw new Error('The token isn\'t allowed to do this. It needs "Contents: Read and write" for this repo.')
  if (r.status >= 500) throw new Error('GitHub is having trouble. It will try again shortly.')
  return r
}
export class Offline extends Error {}

const encode = (s: string) => { let b = ''; for (const x of new TextEncoder().encode(s)) b += String.fromCharCode(x); return btoa(b) }
const decode = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)))

/** Throws unless the repo is reachable with this token and private. */
export async function check(c: Login) {
  const r = await call(c, '')
  if (!r.ok) throw new Error(`Can't find ${c.repo} with this token. Check the name, and that the token has access to that repo.`)
  if (!(await r.json()).private) throw new Error(`${c.repo} is public, so anyone could read your log. Make it private first.`)
}

/** The file, or null if the repo doesn't have one yet. */
export async function pull(c: Login): Promise<Remote | null> {
  const r = await call(c, `/contents/${FILE}`)
  if (r.status === 404) { await check(c); return null }
  if (!r.ok) throw new Error(`GitHub answered with error ${r.status}.`)
  const j = await r.json()
  if (j.content) return { sha: j.sha, text: decode(j.content) }
  const blob = await call(c, `/git/blobs/${j.sha}`) // files over 1 MB come without their content
  if (!blob.ok) throw new Error(`GitHub answered with error ${blob.status}.`)
  return { sha: j.sha, text: decode((await blob.json()).content) }
}

/** Saves over version `sha` and returns the new sha, or null if the file has changed since. */
export async function push(c: Login, text: string, sha?: string): Promise<string | null> {
  const r = await call(c, `/contents/${FILE}`, { method: 'PUT', body: JSON.stringify({ message: 'Update gym log', content: encode(text), sha }) })
  if (r.status === 409 || r.status === 422) return null
  if (!r.ok) throw new Error(`GitHub answered with error ${r.status}.`)
  return (await r.json()).content.sha
}
