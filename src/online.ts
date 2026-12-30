import type { Macros } from './foods'

/** A packet: its numbers per 100 g and, when the label gives one, per serving. Either can be missing. */
export interface Pack { code: string; name: string; brand: string; size: string; per100?: Macros; serving?: { label: string; macros: Macros } }
/** A search result: always has numbers per 100 g. */
export interface Product extends Pack { id: string; per100: Macros }

const API = 'https://search.openfoodfacts.org/search'
const FIELDS = 'code,product_name,product_name_en,brands,quantity,serving_size,serving_quantity,nutriments'
const r1 = (n: number) => Math.round(n * 10) / 10

type Raw = { code?: string; product_name?: string; product_name_en?: string; brands?: string[] | string; quantity?: string; serving_size?: string; serving_quantity?: number | string; nutriments?: Record<string, number | string | undefined> }

const nums = (n: Raw['nutriments'], end: '_100g' | '_serving'): Macros | undefined => {
  const g = (k: string) => { const v = Number(n?.[k + end]); return Number.isFinite(v) && v >= 0 ? v : undefined }
  const kcal = g('energy-kcal') ?? (g('energy') !== undefined ? g('energy')! / 4.184 : undefined) // energy alone is in kJ
  if (!kcal) return undefined
  return { calories: Math.round(kcal), protein: r1(g('proteins') ?? 0), carbs: r1(g('carbohydrates') ?? 0), fat: r1(g('fat') ?? 0) }
}

const odd = (m: Macros, most: number) => m.calories > most || m.protein + m.carbs + m.fat > (most / 900) * 105

/** Reads one Open Food Facts product. Numbers that are missing or impossible are left out. */
export function toPack(p: Raw): Pack | undefined {
  const name = (p.product_name_en || p.product_name || '').trim()
  if (!name) return undefined
  let per100 = nums(p.nutriments, '_100g')
  if (per100 && odd(per100, 900)) per100 = undefined
  const brands = (Array.isArray(p.brands) ? p.brands : (p.brands ?? '').split(','))
    .map((b) => b.replace(/^[a-z]{2}:/, '').trim()).filter(Boolean)
  const grams = Number(p.serving_quantity)
  const label = (p.serving_size ?? '').trim() || (grams > 0 ? `${grams} g` : '')
  let serving: Pack['serving']
  const given = nums(p.nutriments, '_serving')
  if (given && !odd(given, 3000)) serving = { label: label || 'serving', macros: given }
  else if (per100 && grams > 0 && grams < 2000) {
    const f = grams / 100
    serving = { label, macros: { calories: Math.round(per100.calories * f), protein: r1(per100.protein * f), carbs: r1(per100.carbs * f), fat: r1(per100.fat * f) } }
  }
  return { code: p.code ?? '', name, brand: [...new Set(brands)].join(', '), size: (p.quantity ?? '').trim(), per100, serving }
}

/** Turns one search hit into a Product, or nothing when it has no usable numbers per 100 g. */
export function toProduct(p: Raw): Product | undefined {
  const k = toPack(p)
  return k?.per100 ? { ...k, id: k.code || `${k.name}/${k.brand}`, per100: k.per100 } : undefined
}

/** The product with this barcode, or null when Open Food Facts doesn't have it. */
export async function lookupCode(code: string, signal: AbortSignal): Promise<Pack | null> {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`, { signal })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(res.status === 429 ? 'Too many lookups. Wait a minute and try again.' : `Lookup failed (${res.status}). Try again in a minute.`)
  const body = await res.json()
  if (!body.product || body.status === 0) return null
  return toPack({ ...body.product, code }) ?? null
}

/** A barcode as 8 or 13 digits when its check digit is right, otherwise null. 12-digit UPC codes get a leading 0. */
export function gtin(text: string): string | null {
  let d = text.replace(/\D/g, '')
  if (d.length === 12) d = '0' + d
  if (d.length !== 8 && d.length !== 13) return null
  const digits = [...d].map(Number), check = digits.pop()!
  const sum = digits.reverse().reduce((a, n, i) => a + n * (i % 2 ? 1 : 3), 0)
  return (10 - (sum % 10)) % 10 === check ? d : null
}

async function query(q: string, signal: AbortSignal) {
  const url = `${API}?${new URLSearchParams({ q, page_size: '20', fields: FIELDS })}`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(res.status === 429 ? 'Too many searches. Wait a minute and try again.' : `Search failed (${res.status}). Try again in a minute.`)
  const body = await res.json()
  return ((body.hits ?? []) as Raw[]).map(toProduct).filter((p): p is Product => !!p)
}

/** Products sold in India first; when that finds few, the rest of the world after them. */
export async function searchFoods(text: string, signal: AbortSignal): Promise<Product[]> {
  const q = text.replace(/["\\:()[\]{}^~*?!/+-]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!q) return []
  const india = await query(`${q} countries:"en:india"`, signal)
  const all = india.length >= 5 ? india : [...india, ...(await query(q, signal))]
  return [...new Map(all.map((p) => [p.id, p])).values()].slice(0, 10)
}
