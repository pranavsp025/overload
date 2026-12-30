import type { Macros } from './foods'

/** A product from Open Food Facts, with its numbers per 100 g and, when the label gives one, per serving. */
export interface Product { id: string; name: string; brand: string; size: string; per100: Macros; serving?: { label: string; macros: Macros } }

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

/** Turns one search hit into a Product, or nothing when the label numbers are missing or impossible. */
export function toProduct(p: Raw): Product | undefined {
  const name = (p.product_name_en || p.product_name || '').trim()
  const per100 = nums(p.nutriments, '_100g')
  if (!name || !per100 || per100.calories > 900 || per100.protein + per100.carbs + per100.fat > 105) return undefined
  const brands = (Array.isArray(p.brands) ? p.brands : (p.brands ?? '').split(','))
    .map((b) => b.replace(/^[a-z]{2}:/, '').trim()).filter(Boolean)
  const grams = Number(p.serving_quantity)
  const label = (p.serving_size ?? '').trim() || (grams > 0 ? `${grams} g` : '')
  let serving: Product['serving']
  const given = nums(p.nutriments, '_serving')
  if (given) serving = { label: label || 'serving', macros: given }
  else if (grams > 0 && grams < 2000) {
    const f = grams / 100
    serving = { label, macros: { calories: Math.round(per100.calories * f), protein: r1(per100.protein * f), carbs: r1(per100.carbs * f), fat: r1(per100.fat * f) } }
  }
  return { id: p.code || `${name}/${brands.join()}`, name, brand: [...new Set(brands)].join(', '), size: (p.quantity ?? '').trim(), per100, serving }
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
