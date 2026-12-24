import {
  allRoutes,
  bestScore,
  checkRoute,
  goodRoutes,
  LEVELS,
  type FerryData,
  type FerryLevel,
  type FerryLink,
  type FerryMap,
  type FerryStop,
} from './ferry.ts'

/** Colonne occupate in ogni fila. I collegamenti uniscono colonne vicine, quindi non si incrociano mai. */
const SMALL = [[0], [-1, 1], [-2, 0, 2], [-1, 1], [0]]
const BIG = [[0], [-1, 1], [-2, 0, 2], [-1, 1], [-2, 0, 2], [0]]
const HUGE = [[0], [-1, 1], [-2, 0, 2], [-1, 1], [-2, 0, 2], [-1, 1], [0]]
const ISLANDS = [
  ...['Faro', 'Spiaggia', 'Mercato', 'Cantiere', 'Vigna', 'Pineta'],
  ...['Torre', 'Grotta', 'Laguna', 'Mulino', 'Terme', 'Castello'],
]

/** I cinque viaggi: le rotte da confrontare aumentano e il tempo per ognuna cala, un po' alla volta. */
export const PLAN = [
  { rows: SMALL, crowd: 6, limitMs: 22_000 },
  { rows: BIG, crowd: 7, limitMs: 32_000 },
  { rows: BIG, crowd: 8, limitMs: 28_000 },
  { rows: HUGE, crowd: 9, limitMs: 34_000 },
  { rows: HUGE, crowd: 9, limitMs: 30_000 },
]
/** Quanto può costare un tratto. */
const DEAR = 5

type Random = () => number

const between = (min: number, max: number, random: Random) => min + Math.floor(random() * (max - min + 1))

function shuffled<T>(items: readonly T[], random: Random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = between(0, i, random)
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  return result
}

function randomMap(n: number, random: Random): FerryMap {
  const { rows, crowd } = PLAN[n]!
  const names = shuffled(ISLANDS, random)
  const last = rows.length - 1
  const stops = rows.flatMap((columns, row) =>
    columns.map((column): FerryStop => {
      if (row === 0) return { id: 'porto', name: 'Porto', passengers: 0, row, column }
      if (row === last) return { id: 'boa', name: 'Boa', passengers: 0, row, column }
      const name = names.pop()!
      return { id: name.toLowerCase(), name, passengers: between(1, crowd, random), row, column }
    }),
  )
  const links = stops.flatMap((from) =>
    stops
      .filter((to) => to.row === from.row + 1 && (to.row === last || Math.abs(to.column - from.column) === 1))
      .map((to): FerryLink => ({ from: from.id, to: to.id, cost: between(1, DEAR, random) })),
  )
  return { fuel: 0, start: 'porto', end: 'boa', stops, links }
}

/** La rotta di chi va sempre dove sale più gente, senza guardare il carburante. */
function greedyRoute(map: FerryMap): string[] {
  const route = [map.start]
  while (route.at(-1) !== map.end) {
    const next = map.links
      .filter((l) => l.from === route.at(-1))
      .map((l) => map.stops.find((s) => s.id === l.to)!)
      .sort((a, b) => b.passengers - a.passengers)[0]!
    route.push(next.id)
  }
  return route
}

/**
 * Una mappa vale la pena se c'è una scelta vera: una sola rotta migliore, alternative valide che rendono diverso,
 * una rotta più affollata che il carburante non permette e nessuna scorciatoia per chi non ragiona.
 */
export function isInteresting(map: FerryMap): boolean {
  const routes = allRoutes(map)
  const good = goodRoutes(map)
  const [best, second] = good
  return (
    // Circa metà delle rotte arriva: 3 su 6 nella mappa piccola, da 5 a 8 su 12, da 7 a 12 su 18.
    !!best &&
    !!second &&
    good.length >= Math.round(routes.length * 0.4) &&
    good.length <= Math.round(routes.length * 0.67) &&
    best.coins > second.coins &&
    new Set(good.map((one) => one.coins)).size >= Math.ceil(good.length * 0.8) &&
    routes.some((route) => checkRoute(map, route).passengers > best.passengers) &&
    !checkRoute(map, greedyRoute(map)).valid
  )
}

/** La rotta con più gente fra quelle che arrivano: a volte rende meno di una che risparmia carburante. */
export const crowdIsBest = (map: FerryMap) => goodRoutes(map)[0]!.passengers === bestScore(map)

export function generateLevel(n: number, random: Random = Math.random): FerryLevel {
  const { limitMs } = PLAN[n]!
  let map = randomMap(n, random)
  for (let look = 0; look < 600; look++) {
    const costs = allRoutes(map).map((route) => checkRoute(map, route).fuelUsed)
    for (const fuel of shuffled([...new Set(costs)], random)) if (isInteresting({ ...map, fuel })) return { ...map, fuel, limitMs }
    map = randomMap(n, random)
  }
  // Se il caso non aiuta: carburante per tutte le rotte.
  return { ...map, fuel: Math.max(...allRoutes(map).map((route) => checkRoute(map, route).fuelUsed)), limitMs }
}

export const generateFerryData = (random: Random = Math.random): FerryData => ({
  levels: Array.from({ length: LEVELS }, (_, n) => generateLevel(n, random)),
})
