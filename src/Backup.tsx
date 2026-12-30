import { Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { key, valid, type Data } from './gym'
import { LOCAL, type Update } from './store'

export default function Backup({ data, update, synced }: { data: Data; update: Update; synced: boolean }) {
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: `gym-data-${key(new Date())}.json` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  const load = async (f: File) => {
    try {
      const next = JSON.parse(await f.text())
      if (!valid(next)) throw new Error()
      const n = (d: Data) => `${d.exercises.length} exercises and ${d.meals.length} meals`
      if (!confirm(`Replace everything here (${n(data)}) with ${f.name} (${n(next)})?`)) return
      update((d) => { const { rev } = d; delete d.foods; delete d.hidden; delete d.profile; Object.assign(d, next, { rev }) })
      setMsg('Imported.')
    } catch { setMsg(`${f.name} isn't an Overload export. Nothing was changed.`) }
  }
  return (
    <section>
      <h2>Your data</h2>
      <p className="muted">{LOCAL ? (synced ? 'Saved in this browser and in your private repo.' : 'Saved only in this browser. Clearing its data erases your log, so export a copy now and then.') : 'Saved in data/gym-data.json on the computer running Overload.'}</p>
      <div className="fields">
        <button className="btn wide" onClick={save}><Download />Export</button>
        <button className="btn wide" onClick={() => file.current?.click()}><Upload />Import</button>
      </div>
      <input ref={file} type="file" accept=".json,application/json" aria-label="Import file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) load(f); e.target.value = '' }} />
      {msg && <p role="status">{msg}</p>}
    </section>
  )
}
