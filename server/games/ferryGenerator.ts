import { randomInt } from 'node:crypto'
import { allRoutes, checkRoute, type FerryLink, type FerryMap, type FerryStop } from '../../shared/ferry.ts'

/** Colonne occupate in ogni fila. I collegamenti uniscono colonne vicine, quindi non si incrociano mai. */
const ROWS = [[0], [-1, 1], [-2, 0, 2], [-1, 1], [-2, 0, 2], [0]]
const ISLANDS = ['Faro', 'Spiaggia', 'Mercato', 'Cantiere', 'Vigna', 'Pineta', 'Torre', 'Grotta', 'Laguna', 'Mulino']

const between = (min: number, max: number) => randomInt(min, max + 1)

function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

function randomMap(): FerryMap {
  const names = shuffled(ISLANDS)
  const last = ROWS.length - 1
  const stops = ROWS.flatMap((columns, row) =>
    columns.map((column): FerryStop => {
      if (row === 0) return { id: 'porto', name: 'Porto', passengers: 0, row, column }
      if (row === last) return { id: 'boa', name: 'Boa', passengers: 0, row, column }
      const name = names.pop()!
      return { id: name.toLowerCase(), name, passengers: between(1, 6), row, column }
    }),
  )
  const links = stops.flatMap((from) =>
    stops
      .filter((to) => to.row === from.row + 1 && (to.row === last || Math.abs(to.column - from.column) === 1))
      .map((to): FerryLink => ({ from: from.id, to: to.id, cost: between(1, 4) })),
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
      .sort((a, b) => b.passengers - a.passengers)[0]
    route.push(next.id)
  }
  return route
}

/**
 * Una mappa vale la pena se c'è una scelta vera:
 * una sola rotta migliore, alternative valide con punteggi diversi,
 * una rotta più ricca che il carburante non permette e nessuna scorciatoia per chi non ragiona.
 */
export function isInteresting(map: FerryMap): boolean {
  const checks = allRoutes(map).map((route) => checkRoute(map, route))
  const valid = checks.filter((c) => c.valid).map((c) => c.passengers)
  const best = Math.max(...valid)
  return (
    valid.length >= 4 &&
    valid.length <= 8 &&
    new Set(valid).size >= 4 &&
    valid.filter((p) => p === best).length === 1 &&
    checks.some((c) => c.passengers > best) &&
    !checkRoute(map, greedyRoute(map)).valid
  )
}

export function generateFerryMap(): FerryMap {
  for (;;) {
    const map = randomMap()
    const costs = allRoutes(map).map((route) => checkRoute(map, route).fuelUsed)
    for (const fuel of shuffled([...new Set(costs)])) {
      const candidate = { ...map, fuel }
      if (isInteresting(candidate)) return candidate
    }
  }
}
