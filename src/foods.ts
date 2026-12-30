// Works out calories and macros from text like "2 eggs, 150g rice and a banana".

export interface Macros { calories: number; protein: number; carbs: number; fat: number }
/** A food the user added. Values are for 100 g, or for one piece/serving when per is 'piece'. */
/** A food you added. code is the packet's barcode, when it came from a scan. */
export interface CustomFood extends Macros { name: string; per: '100g' | 'piece'; code?: string }
interface Food extends Macros { name: string; keys: string[][]; piece: number; label: string; cup: number; custom?: CustomFood }
export interface Item { text: string; query: string; food?: string; amount: string; macros?: Macros; close: boolean; custom?: CustomFood; problem?: string }

// name | other names | kcal,protein,carbs,fat per 100 g | grams in one piece or usual serving | what that is | grams in a cup
// Approximate typical values, cooked unless the name says raw or dry.
const TABLE = `
Egg|boiled egg,whole egg,poached egg|155,12.6,1.1,10.6|50|egg|
Fried egg||196,13.6,0.8,14.8|46|egg|
Scrambled egg|egg bhurji|149,10,1.6,11|100|serving|220
Omelette|omelet,masala omelette|154,10.6,0.6,11.7|120|omelette|
Egg white||52,10.9,0.7,0.2|33|egg white|243
Chicken breast|chicken|165,31,0,3.6|120|breast|140
Raw chicken breast|raw chicken|120,22.5,0,2.6|170|breast|
Chicken thigh||209,26,0,10.9|90|thigh|140
Chicken drumstick|drumstick,chicken leg|172,28,0,5.7|60|drumstick|
Fried chicken|kfc|260,22,9,15|110|piece|
Chicken wing||250,24,3,16|35|wing|
Chicken nugget|nugget|296,15,16,19|16|nugget|
Chicken curry||125,12,4,7|240|serving|240
Butter chicken|chicken tikka masala|150,11,6,9|240|serving|240
Chicken tikka|tandoori chicken|150,24,3,4.5|150|serving|
Mutton curry|lamb curry,goat curry|150,13,4,9|240|serving|240
Mutton|lamb,goat|258,25.5,0,16.5|100|serving|
Beef|ground beef,minced beef|250,26,0,15|100|serving|
Beef steak|steak|217,30,0,10|200|steak|
Beef curry||150,14,4,8.5|240|serving|240
Pork|pork chop|231,26,0,14|120|serving|
Bacon||541,37,1.4,42|8|slice|
Ham||145,21,1.5,5.5|28|slice|
Sausage|hot dog sausage|300,13,3,26|60|sausage|
Turkey breast|turkey|135,30,0,0.7|100|serving|
Salmon||206,22,0,12.4|125|fillet|
Tuna|canned tuna,tinned tuna|116,25.5,0,0.8|120|can|150
White fish|fish,cod,tilapia|110,23,0,1.7|120|fillet|
Fish curry||110,13,3.5,5|240|serving|240
Fish fry|fried fish|220,17,10,12.5|100|piece|
Prawn|shrimp|99,24,0.2,0.3|100|serving|145
Paneer|cottage cheese indian|296,19,4,23|100|serving|
Paneer butter masala|paneer curry,paneer makhani|190,8,7,15|240|serving|240
Palak paneer||140,7,5,10.5|240|serving|240
Tofu||120,13,3,7|100|serving|
Soya chunk|soy chunk,meal maker|345,52,33,0.5|50|serving|60
Whey protein|whey,protein powder,protein shake|390,78,8,5|30|scoop|
Rice|white rice|130,2.7,28,0.3|180|serving|180
Raw rice|dry rice,uncooked rice|360,7,79,0.7|75|serving|190
Brown rice||123,2.7,25.6,1|180|serving|195
Fried rice|veg fried rice,egg fried rice|170,4.5,27,4.8|250|serving|180
Chicken fried rice||175,8,24,5|250|serving|180
Jeera rice|ghee rice|160,2.8,28,4|180|serving|180
Chicken biryani|biryani|165,9,19,5.8|300|serving|200
Mutton biryani||185,9,19,8|300|serving|200
Veg biryani|vegetable biryani,pulao,veg pulao|145,3.2,23,4.5|300|serving|190
Curd rice||105,3,16,3|250|serving|220
Lemon rice||160,3,27,4.5|200|serving|180
Khichdi|pongal|115,4,18,3|250|serving|230
Roti|chapati,chapathi,phulka|280,9,50,4.5|40|roti|
Paratha|parantha|320,7,45,13|80|paratha|
Aloo paratha||250,5.5,37,9|120|paratha|
Porotta|parotta,kerala porotta|340,7,47,14|80|porotta|
Naan||300,9,50,7|90|naan|
Butter naan||330,8.5,49,11|95|naan|
Puri|poori|350,7,42,18|25|puri|
Bread|white bread,toast,bread slice|265,9,49,3.2|28|slice|
Brown bread|whole wheat bread,wheat bread|250,12,43,3.5|30|slice|
Bun|burger bun,pav|280,9,49,5|55|bun|
Bagel||265,10,52,1.6|100|bagel|
Croissant||406,8.2,46,21|57|croissant|
Tortilla|wrap|300,8,50,7.5|45|tortilla|
Dosa|plain dosa|170,4,29,4|90|dosa|
Masala dosa||175,4,27,6|180|dosa|
Idli|idly|130,4.3,26.5,0.6|45|idli|
Vada|medu vada|290,10,28,15.5|45|vada|
Uttapam|uthappam|165,4.5,27,4.3|130|uttapam|
Appam||140,2.5,27,2.5|70|appam|
Puttu||175,3.2,33,3|150|serving|150
Idiyappam|string hopper|150,2.7,33,0.6|60|piece|
Upma||125,3.3,19,4|200|serving|200
Poha|aval upma|140,2.8,24,3.7|180|serving|160
Sambar||55,2.6,8,1.4|200|serving|240
Rasam||25,1,4,0.6|200|serving|240
Coconut chutney|chutney|190,3,8,17|30|serving|240
Dal|daal,cooked dal,lentil,cooked lentil,dal fry,dal tadka|110,6.5,16,2.5|200|serving|200
Raw dal|dry dal,raw lentil,dry lentil|350,24,60,1.5|50|serving|190
Dal makhani||135,6,14,6.3|200|serving|240
Rajma|rajma curry,kidney bean|125,7.5,20,1.8|200|serving|200
Chole|chana masala,chickpea curry,kadala curry|140,6.5,19,4.5|200|serving|240
Chickpea|chana,boiled chana|164,8.9,27,2.6|100|serving|164
Green gram|moong,sprout,mung bean|105,7,19,0.4|100|serving|200
Black bean|bean|132,8.9,24,0.5|100|serving|172
Baked bean||94,5,17,0.6|200|serving|250
Hummus||200,7.5,16,12.5|30|serving|240
Vegetable curry|veg curry,mixed vegetable curry,sabzi,sabji,kurma|90,2.3,9,5|200|serving|240
Aloo gobi|potato curry|95,2.2,12,4.3|200|serving|240
Thoran|poriyal,cabbage thoran|85,2.2,7.5,5.3|100|serving|120
Avial||95,2,8,6.2|200|serving|220
Oats|dry oat,rolled oat|380,13,67,6.8|40|serving|85
Oatmeal|porridge,cooked oat|71,2.5,12,1.5|240|serving|240
Overnight oats||140,6,20,4|250|serving|240
Cornflakes|corn flake,cereal|370,7.5,84,0.8|35|serving|30
Muesli||370,10,66,7|50|serving|90
Granola||470,10,60,21|50|serving|110
Milk|whole milk,full cream milk|62,3.2,4.8,3.3|250|glass|245
Toned milk|low fat milk,semi skimmed milk|50,3.3,4.8,2|250|glass|245
Skim milk|skimmed milk|35,3.4,5,0.2|250|glass|245
Soy milk||43,3.3,3,1.8|250|glass|245
Almond milk||15,0.5,0.4,1.2|250|glass|245
Curd|yogurt,yoghurt,dahi|61,3.5,4.7,3.3|150|serving|245
Greek yogurt|greek yoghurt|73,9.5,4,2|170|serving|245
Buttermilk|chaas,moru|25,1.5,2.5,1|250|glass|245
Lassi|sweet lassi|80,2.6,12,2.4|250|glass|245
Cottage cheese||98,11,3.4,4.3|110|serving|220
Cheese|cheddar,cheese slice|390,23,3,32|20|slice|115
Mozzarella||285,22,2.5,21|28|serving|112
Butter||717,0.9,0.1,81|10|serving|227
Ghee||890,0,0,99|5|tsp|220
Oil|cooking oil,olive oil,coconut oil|884,0,0,100|14|tbsp|218
Mayonnaise|mayo|680,1,1.5,75|14|tbsp|225
Ketchup|tomato sauce|105,1.2,26,0.2|15|tbsp|240
Peanut butter||598,24,21,50|16|tbsp|255
Jam||260,0.4,66,0.1|20|tbsp|320
Honey||304,0.3,82,0|21|tbsp|340
Sugar||390,0,100,0|4|tsp|200
Jaggery||380,0.4,96,0.1|10|piece|200
Banana||89,1.1,22.8,0.3|118|banana|150
Apple||52,0.3,13.8,0.2|180|apple|125
Orange||47,0.9,11.8,0.1|130|orange|180
Mango||60,0.8,15,0.4|200|mango|165
Grape||69,0.7,18,0.2|80|serving|150
Watermelon||30,0.6,7.6,0.2|280|serving|152
Papaya||43,0.5,10.8,0.3|145|serving|145
Pineapple||50,0.5,13,0.1|165|serving|165
Guava||68,2.6,14.3,1|100|guava|165
Pomegranate||83,1.7,18.7,1.2|140|pomegranate|174
Strawberry||32,0.7,7.7,0.3|12|strawberry|150
Blueberry||57,0.7,14.5,0.3|75|serving|148
Kiwi||61,1.1,14.7,0.5|70|kiwi|180
Pear||57,0.4,15,0.1|178|pear|140
Avocado||160,2,8.5,14.7|140|avocado|150
Date||277,1.8,75,0.2|24|date|147
Raisin||299,3.1,79,0.5|30|serving|150
Potato|boiled potato,baked potato,aloo|87,1.9,20,0.1|150|potato|156
Sweet potato||90,2,20.7,0.2|130|sweet potato|200
Mashed potato||113,2,16,4.4|210|serving|210
French fries|fries,chip fry|312,3.4,41,15|115|serving|
Tapioca|kappa,cassava|140,1.2,34,0.3|200|serving|200
Broccoli||35,2.4,7.2,0.4|90|serving|156
Spinach|palak|23,2.9,3.6,0.4|90|serving|180
Carrot||41,0.9,9.6,0.2|61|carrot|128
Cucumber||15,0.7,3.6,0.1|150|serving|120
Tomato||18,0.9,3.9,0.2|120|tomato|180
Onion||40,1.1,9.3,0.1|110|onion|160
Green pea|pea|84,5.4,15.6,0.2|80|serving|160
Sweet corn|corn|96,3.4,21,1.5|100|serving|165
Mushroom||28,2.2,5.3,0.5|70|serving|156
Salad|green salad,vegetable salad|20,1.2,4,0.2|150|serving|70
Mixed vegetable|vegetable,veggie|60,2.8,12,0.3|150|serving|160
Almond|badam|579,21,21.6,50|1.2|almond|143
Cashew||553,18,30,44|1.6|cashew|137
Walnut||654,15,13.7,65|4|half|100
Peanut|groundnut|567,26,16,49|30|serving|146
Mixed nut|nut|607,20,21,54|30|serving|140
Chia seed||486,17,42,31|12|tbsp|170
Pasta|spaghetti,macaroni|158,5.8,31,0.9|200|serving|140
Dry pasta|raw pasta,uncooked pasta|371,13,75,1.5|80|serving|100
Mac and cheese|mac cheese|165,6.5,19,7|200|serving|200
Instant noodles|maggi,ramen|140,3,19,5.7|300|packet|250
Noodles|hakka noodle,chow mein,veg noodle|160,4,24,5.3|250|serving|160
Pizza|cheese pizza|266,11,33,10|107|slice|
Burger|chicken burger,hamburger|255,13,25,11.5|200|burger|
Veg burger||230,6.5,31,9|180|burger|
Sandwich|chicken sandwich|230,13,24,9|180|sandwich|
Veg sandwich|vegetable sandwich|210,6.5,29,7.5|150|sandwich|
Shawarma|chicken shawarma,chicken roll|215,12,20,9.5|250|roll|
Alfaham|al faham,grilled chicken with skin|215,26,1.5,11.5|250|serving|
Momo|chicken momo,dumpling|185,9,23,6|28|momo|
Samosa||300,5,33,17|80|samosa|
Pakora|pakoda,bajji,bhajji|290,7,28,17|25|piece|
Pav bhaji||150,4,21,5.5|350|serving|
Potato chips|chip,crisp,lay|536,7,53,35|28|serving|
Popcorn||387,13,78,4.5|24|serving|8
Biscuit|marie biscuit,cookie|480,6.5,68,20|10|biscuit|
Chocolate|milk chocolate|535,7.7,59,30|40|bar|
Dark chocolate||590,7.8,46,42|10|square|
Ice cream||207,3.5,24,11|66|scoop|132
Cake||370,4.5,52,16|80|slice|
Doughnut|donut|420,5,50,22|60|doughnut|
Gulab jamun||325,5,50,12|45|piece|
Payasam|kheer|150,3.5,24,4.5|150|serving|240
Protein bar||360,33,38,11|60|bar|
Tea|milk tea,chai|40,1.1,6,1.2|150|cup|240
Black tea|green tea,lemon tea|1,0,0.2,0|240|cup|240
Coffee|milk coffee|45,1.4,6.3,1.5|150|cup|240
Black coffee|americano,espresso|2,0.2,0,0|240|cup|240
Latte|cappuccino|50,3.1,4.6,2.1|300|cup|240
Cola|coke,pepsi,soda,soft drink,sprite|42,0,10.6,0|330|can|245
Diet coke|coke zero,diet cola|0,0,0,0|330|can|245
Orange juice|juice,fruit juice|45,0.7,10.4,0.2|250|glass|248
Coconut water|tender coconut|19,0.5,4,0.2|250|glass|240
Milkshake||110,3.3,17,3.3|300|glass|245
Water||0,0,0,0|250|glass|240
`

const single = (w: string) =>
  /^(cookies|brownies|smoothies)$/.test(w) ? w.slice(0, -1)
    : w.endsWith('ies') && w.length > 4 ? w.slice(0, -3) + 'y'
    : /(oes|ches|shes|xes)$/.test(w) ? w.slice(0, -2)
    : w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w
const FILLER = new Set(['of', 'the', 'some', 'my', 'x', 'cooked', 'grilled', 'steamed', 'roasted', 'plain', 'fresh', 'homemade', 'ripe', 'hot', 'cold', 'medium'])
const words = (s: string) => s.toLowerCase().replace(/['’]/g, '').split(/[^\p{L}\p{N}.%]+/u).filter(Boolean).map(single)

const BUILT_IN: Food[] = TABLE.trim().split('\n').map((l) => {
  const [name, alias, macros, piece, label, cup] = l.split('|')
  const [calories, protein, carbs, fat] = macros.split(',').map(Number)
  return { name, keys: [name, ...alias.split(',').filter(Boolean)].map(words), calories, protein, carbs, fat, piece: Number(piece), label, cup: Number(cup) || 0 }
})
export const FOOD_COUNT = BUILT_IN.length

const GRAMS: Record<string, number> = { g: 1, gm: 1, gram: 1, kg: 1000, ml: 1, l: 1000, litre: 1000, liter: 1000, oz: 28.35 }
const CUPS: Record<string, number> = { cup: 1, bowl: 1.25, plate: 2, katori: 0.625, tbsp: 1 / 16, tablespoon: 1 / 16, spoon: 1 / 16, tsp: 1 / 48, teaspoon: 1 / 48 }
const PIECES = ['piece', 'pc', 'slice', 'serving', 'portion', 'scoop', 'glass', 'can', 'bottle', 'packet', 'pack', 'bar', 'fillet', 'handful']
const UNIT = [...Object.keys(GRAMS), ...Object.keys(CUPS), ...PIECES].sort((a, b) => b.length - a.length).join('|')
const AMOUNT = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:(${UNIT})s?(?![\\p{L}]))?`, 'u')
const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const FRACTIONS: Record<string, string> = { '½': '.5', '¼': '.25', '¾': '.75' }

function readAmount(part: string) {
  let t = part.toLowerCase()
    .replace(/(\d*)\s*([½¼¾])/g, (_, n, f) => `${n || 0}${FRACTIONS[f]}`)
    .replace(/(?:(\d+)\s+)?(\d+)\/(\d+)/g, (m, n, a, b) => (Number(b) ? String(Number(n ?? 0) + a / b) : m))
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\bhalf(?: an?)?\b/g, '0.5').replace(/\bquarter(?: an?)?\b/g, '0.25')
    .replace(/^\s*an?\s+/, '1 ')
    .replace(new RegExp(`^\\s*(?=(?:${UNIT})s? of )`), '1 ') // "glass of milk"
  NUMBERS.forEach((n, i) => { t = t.replace(new RegExp(`\\b${n}\\b`, 'g'), String(i + 1)) })
  let times = 1 // "2 x 150g chicken"
  t = t.replace(/(\d+(?:\.\d+)?)\s*[x×*]\s*(?=\d)/, (_, n) => { times = Number(n); return '' })
  const m = t.match(AMOUNT)
  if (m) t = t.replace(m[0], ' ')
  let size = 1
  t = t.replace(/\b(small|large|big)\b/, (s) => { size = s === 'small' ? 0.75 : 1.25; return '' })
  return { n: (m ? Number(m[1]) : 1) * times, unit: m?.[2], size, words: words(t).filter((w) => !FILLER.has(w)) }
}

/** Best food for the words. close = it only partly matches what was typed. */
function find(q: string[], foods: Food[]): { food: Food; close: boolean } | undefined {
  let best: { food: Food; close: boolean; score: number } | undefined
  for (const food of foods) for (const all of food.keys) {
    const k = all.filter((w) => !FILLER.has(w))
    let score = 0, close = false
    if (k.every((w) => q.includes(w))) {
      close = new Set(k).size < new Set(q).size
      // more matching words first, then the later word: "chicken pizza" is a pizza
      score = 1000 * k.length + 10 * q.lastIndexOf(k.at(-1)!) + (close ? 0 : 5000)
    } else if (q.every((w) => w.length > 2 && k.some((o) => o.startsWith(w)))) {
      close = true
      score = 100 - k.join('').length
    }
    if (score > (best?.score ?? 0)) best = { food, close, score }
  }
  return best
}

const r1 = (n: number) => Math.round(n * 10) / 10

export function lookup(text: string, custom: CustomFood[] = []): Item[] {
  const own: Food[] = custom.map((c) => ({ ...c, keys: [words(c.name)], piece: 100, label: c.per === 'piece' ? 'serving' : '', cup: 0, custom: c }))
  const foods = [...own, ...BUILT_IN]
  return text.replace(/\bmac (?:and|&|n) cheese\b/gi, 'mac cheese')
    .split(/,(?!\d)|(?<!\d),|[\n;+&]|\b(?:and|with)\b/i).map((s) => s.trim()).filter(Boolean)
    .flatMap((part): Item[] => {
      const a = readAmount(part)
      if (!a.words.length) return []
      const base = { text: part, query: a.words.join(' '), amount: '', close: false }
      const hit = find(a.words, foods)
      if (!hit) return [{ ...base, problem: 'Not on the list' }]
      const { food, close } = hit, byPiece = food.custom?.per === 'piece'
      const found = { ...base, food: food.name, close, custom: food.custom }
      // a bare number that's too big to be a count means grams
      const unit = a.unit ?? (a.n >= 20 && food.piece >= 5 && !byPiece ? 'g' : '')
      let grams: number
      if (byPiece) {
        if (GRAMS[unit]) return [{ ...found, problem: 'Saved per serving, so give a count instead of a weight' }]
        grams = a.n * 100
      } else if (GRAMS[unit]) grams = a.n * GRAMS[unit]
      else if (CUPS[unit]) grams = a.n * CUPS[unit] * (food.cup || 200)
      else if (unit === 'handful') grams = a.n * 30
      else grams = a.n * food.piece
      grams *= a.size
      const f = grams / 100
      return [{
        ...found,
        amount: byPiece ? `${r1(f)} × serving` : `${r1(grams)} g`,
        macros: { calories: Math.round(food.calories * f), protein: r1(food.protein * f), carbs: r1(food.carbs * f), fat: r1(food.fat * f) },
      }]
    })
}

export const total = (items: Item[]): Macros => {
  const s = (k: keyof Macros) => r1(items.reduce((a, i) => a + (i.macros?.[k] ?? 0), 0))
  return { calories: Math.round(s('calories')), protein: s('protein'), carbs: s('carbs'), fat: s('fat') }
}
export const sameName = (a: string, b: string) => words(a).join(' ') === words(b).join(' ')
/** For tests: the built-in rows. */
export const builtIn = () => BUILT_IN
