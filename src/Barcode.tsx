import { ScanBarcode, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CustomFood, Macros } from './foods'
import { gtin, lookupCode, type Pack } from './online'
import { Field, Num } from './ui'

const KEYS = ['calories', 'protein', 'carbs', 'fat'] as const
const ZERO: Macros = { calories: 0, protein: 0, carbs: 0, fat: 0 }
const r1 = (n: number) => Math.round(n * 10) / 10
const line = (m: Macros) => `${Math.round(m.calories)} kcal · P ${r1(m.protein)} · C ${r1(m.carbs)} · F ${r1(m.fat)}`
const times = (m: Macros, f: number): Macros => ({ calories: Math.round(m.calories * f), protein: r1(m.protein * f), carbs: r1(m.carbs * f), fat: r1(m.fat * f) })
const title = (p: Pack) => (p.brand && !p.name.toLowerCase().includes(p.brand.split(',')[0].toLowerCase()) ? `${p.brand.split(',')[0]} ${p.name}` : p.name)
const fromFood = (f: CustomFood): Pack => {
  const m = { calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat }
  return { code: f.code ?? '', name: f.name, brand: '', size: '', ...(f.per === '100g' ? { per100: m } : { serving: { label: 'serving', macros: m } }) }
}

type Stage =
  | { step: 'camera' }
  | { step: 'busy'; code: string }
  | { step: 'found'; code: string; pack: Pack; saved: boolean }
  | { step: 'missing'; code: string; name: string }
  | { step: 'error'; code: string; message: string }

/**
 * Scan a packet's barcode, look it up (your own foods first, then Open Food Facts) and log it.
 * Whatever you log or save remembers the barcode, so the next scan of that packet works offline.
 */
export default function Barcode({ foods, onAdd, onSave, onClose }: {
  foods: CustomFood[]
  onAdd: (food: Macros & { name: string }, servings: number) => void
  onSave: (f: CustomFood) => void
  onClose: () => void
}) {
  const [stage, setStage] = useState<Stage>({ step: 'camera' })
  const stop = useRef<AbortController | null>(null)
  useEffect(() => () => stop.current?.abort(), [])

  const find = async (code: string) => {
    const mine = foods.find((f) => f.code === code)
    if (mine) return setStage({ step: 'found', code, pack: fromFood(mine), saved: true })
    if (!navigator.onLine) return setStage({ step: 'error', code, message: "You're offline. Looking up a new packet needs the internet." })
    stop.current?.abort()
    const ctl = (stop.current = new AbortController())
    setStage({ step: 'busy', code })
    try {
      const pack = await lookupCode(code, ctl.signal)
      if (!pack) setStage({ step: 'missing', code, name: '' })
      else if (!pack.per100 && !pack.serving) setStage({ step: 'missing', code, name: title(pack) })
      else setStage({ step: 'found', code, pack, saved: false })
    } catch (e) {
      if (ctl.signal.aborted) return
      setStage({ step: 'error', code, message: e instanceof TypeError ? "Couldn't reach Open Food Facts. Check the connection and try again." : (e as Error).message })
    }
  }
  const keep = (p: Pack, code: string): CustomFood => {
    const f: CustomFood = p.per100 ? { name: title(p), per: '100g', ...p.per100, code } : { name: title(p), per: 'piece', ...p.serving!.macros, code }
    onSave(f)
    return f
  }

  return (
    <div className="teach barcode" role="group" aria-label="Scan a barcode">
      {stage.step === 'camera' && <Camera onCode={find} />}
      {stage.step === 'busy' && <><h3>Barcode {stage.code}</h3><p className="muted" role="status">Looking it up…</p></>}
      {stage.step === 'error' && <>
        <h3>Barcode {stage.code}</h3>
        <p className="warn" role="status"><TriangleAlert />{stage.message}</p>
        <div className="row"><button type="button" className="btn small primary" onClick={() => find(stage.code)}>Try again</button></div>
      </>}
      {stage.step === 'missing' && <Label code={stage.code} name={stage.name} onSave={(f) => { onSave(f); setStage({ step: 'found', code: stage.code, pack: fromFood(f), saved: true }) }} />}
      {stage.step === 'found' && <Amount key={stage.code} pack={stage.pack} saved={stage.saved}
        onAdd={(food, n) => { if (!stage.saved) keep(stage.pack, stage.code); onAdd(food, n); onClose() }}
        onSave={() => { keep(stage.pack, stage.code); setStage({ ...stage, saved: true }) }} />}
      <div className="row">
        {stage.step !== 'camera' && <button type="button" className="btn small" onClick={() => setStage({ step: 'camera' })}><ScanBarcode />Scan another</button>}
        <button type="button" className="btn small" onClick={onClose}>{stage.step === 'found' && stage.saved ? 'Done' : 'Cancel'}</button>
      </div>
    </div>
  )
}

/** The live camera, reading barcodes until one is found. Typing the number works too. */
function Camera({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<'opening' | 'live' | string>('opening') // anything else is a problem to show
  const [typed, setTyped] = useState('')
  const found = useRef(onCode)
  found.current = onCode
  useEffect(() => {
    let off = false, timer = 0, stream: MediaStream | undefined
    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setState("This browser can't use the camera here. Type the number instead.")
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }) } catch (e) {
        if (!off) setState((e as Error).name === 'NotAllowedError' ? 'Camera access is off for this site. Allow it in your browser settings, or type the number instead.' : "Couldn't open the camera. Type the number instead.")
        return
      }
      if (off) return stream.getTracks().forEach((t) => t.stop())
      const v = video.current!
      v.srcObject = stream
      await v.play().catch(() => {})
      setState('live')
      const read = await reader()
      const tick = async () => {
        if (off) return
        const text = v.readyState >= 2 ? await read(v) : null
        const code = text && gtin(text)
        if (code && !off) { navigator.vibrate?.(60); return found.current(code) }
        timer = window.setTimeout(tick, 150)
      }
      tick()
    })()
    return () => { off = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()) }
  }, [])

  const code = gtin(typed), digits = typed.replace(/\D/g, '').length
  const problem = state !== 'opening' && state !== 'live'
  return (
    <>
      <h3>Scan a barcode</h3>
      <div className="viewfinder" hidden={problem}><video ref={video} playsInline muted aria-label="Camera" /><i aria-hidden /></div>
      {problem ? <p className="warn" role="status"><TriangleAlert />{state}</p>
        : <p className="muted">{state === 'live' ? 'Hold the barcode flat, across the middle of the box.' : 'Opening the camera…'}</p>}
      <div className="row search">
        <input aria-label="Barcode number" inputMode="numeric" placeholder="Or type the barcode number" value={typed} onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (code) onCode(code) } }} />
        <button type="button" className="btn small" disabled={!code} onClick={() => code && onCode(code)}>Look up</button>
      </div>
      {!code && digits >= 8 && <p className="warn"><TriangleAlert />That number doesn't check out. Look at the digits again.</p>}
    </>
  )
}

/** Reads a barcode from a video frame: the browser's own reader when it has one, otherwise the bundled one. */
async function reader(): Promise<(v: HTMLVideoElement) => Promise<string | null>> {
  const Native = (window as unknown as { BarcodeDetector?: { new (o: object): { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> }; getSupportedFormats: () => Promise<string[]> } }).BarcodeDetector
  if (Native && (await Native.getSupportedFormats().catch((): string[] => [])).includes('ean_13')) {
    const d = new Native({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })
    return (v) => d.detect(v).then((r) => r[0]?.rawValue ?? null, () => null)
  }
  const { decode } = await import('./zxing')
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true })!
  return async (v) => {
    const scale = Math.min(1, 800 / v.videoWidth)
    canvas.width = Math.round(v.videoWidth * scale); canvas.height = Math.round(v.videoHeight * scale)
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
    return decode(canvas)
  }
}

/** A found packet: pick an amount, then log it. */
function Amount({ pack, saved, onAdd, onSave }: { pack: Pack; saved: boolean; onAdd: (food: Macros & { name: string }, servings: number) => void; onSave: () => void }) {
  const [unit, setUnit] = useState<'serving' | 'g'>(pack.serving ? 'serving' : 'g')
  const [n, setN] = useState(pack.serving ? 1 : 100)
  const name = title(pack)
  const each = unit === 'serving' ? pack.serving!.macros : times(pack.per100!, n / 100)
  const total = unit === 'serving' ? times(each, n) : each
  return (
    <>
      <h3>{name}</h3>
      {(pack.brand || pack.size) && <p className="muted">{[pack.brand, pack.size].filter(Boolean).join(' · ')}</p>}
      {pack.per100 && <p className="muted">100 g: {line(pack.per100)}</p>}
      {pack.serving && <p className="muted">Serving{pack.serving.label !== 'serving' && `, ${pack.serving.label}`}: {line(pack.serving.macros)}</p>}
      {pack.serving && pack.per100 && (
        <div className="chips" role="group" aria-label="Measure in">
          <button type="button" aria-pressed={unit === 'serving'} onClick={() => { setUnit('serving'); setN(1) }}>Servings</button>
          <button type="button" aria-pressed={unit === 'g'} onClick={() => { setUnit('g'); setN(100) }}>Grams</button>
        </div>
      )}
      <Field label="How much" unit={unit === 'g' ? 'g' : 'servings'}><Num label={unit === 'g' ? 'Grams eaten' : 'Servings eaten'} value={n} onChange={setN} /></Field>
      <p><b>{line(total)}</b></p>
      <div className="row">
        <button type="button" className="btn small primary" disabled={!(n > 0)} onClick={() => onAdd(unit === 'g' ? { name: `${name}, ${n} g`, ...each } : { name, ...each }, unit === 'g' ? 1 : n)}>Add meal</button>
        {saved ? <span className="muted">Saved to your foods</span> : <button type="button" className="btn small" onClick={onSave}>Save for later</button>}
      </div>
    </>
  )
}

/** Not in Open Food Facts: type the nutrition table from the packet once, and it's remembered under the barcode. */
function Label({ code, name: start, onSave }: { code: string; name: string; onSave: (f: CustomFood) => void }) {
  const [name, setName] = useState(start)
  const [per, setPer] = useState<CustomFood['per']>('100g')
  const [m, setM] = useState<Macros>(ZERO)
  const ready = name.trim() && m.calories > 0
  return (
    <>
      <h3>Barcode {code}</h3>
      <p className="muted" role="status">{start ? `Found ${start}, but without its nutrition numbers.` : 'Not in Open Food Facts yet.'} Type them from the nutrition table on the packet, once. Next time this barcode is remembered.</p>
      <input aria-label="Food name" placeholder="Name, like Amul Masti Dahi" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="chips">
        <button type="button" aria-pressed={per === '100g'} onClick={() => setPer('100g')}>Per 100 g</button>
        <button type="button" aria-pressed={per === 'piece'} onClick={() => setPer('piece')}>Per serving</button>
      </div>
      <div className="fields four">
        {KEYS.map((k) => <Field key={k} label={k === 'calories' ? 'kcal' : `${k[0].toUpperCase()}${k.slice(1)} g`}><Num label={`Label ${k}`} value={m[k]} onChange={(v) => setM({ ...m, [k]: v })} /></Field>)}
      </div>
      <div className="row"><button type="button" className="btn small primary" disabled={!ready} onClick={() => onSave({ name: name.trim(), per, ...m, code })}>Save food</button></div>
    </>
  )
}
