/**
 * Regole de "L'ultimo traghetto", usate identiche da client (per mostrare) e server (per verificare).
 * La mappa è a file: si parte dal Porto, fila 0, e ogni collegamento porta alla fila successiva.
 *
 * La partita sono cinque viaggi, ognuno con la sua mappa e il suo tempo. Ogni passeggero paga il biglietto e il carburante
 * che avanza si rivende: la rotta migliore non è sempre la più affollata. Se il tempo finisce prima di salpare, si parte con
 * la rotta che c'è: se arriva alla Boa vale lo stesso, se no quel viaggio vale zero.
 */
import { z } from 'zod'
import { accuracyOf } from './games.ts'

export type FerryStop = {
  id: string
  name: string
  passengers: number
  row: number
  /** Da -2 (sinistra) a 2 (destra). */
  column: number
}

export type FerryLink = { from: string; to: string; cost: number }

export type FerryMap = {
  fuel: number
  start: string
  end: string
  stops: FerryStop[]
  links: FerryLink[]
}

export function getStop(map: FerryMap, id: string): FerryStop {
  const stop = map.stops.find((s) => s.id === id)
  if (!stop) throw new Error(`Fermata sconosciuta: ${id}`)
  return stop
}

export const getLink = (map: FerryMap, from: string, to: string) => map.links.find((l) => l.from === from && l.to === to)

/**
 * Nuova rotta dopo il tocco su una fermata, oppure null se da qui non ci si arriva.
 * Toccare una fermata già scelta riporta indietro fino a lì; toccare un'alternativa devia la rotta.
 */
export function tapStop(map: FerryMap, route: string[], id: string): string[] | null {
  const visited = route.indexOf(id)
  if (visited >= 0) return route.slice(0, visited + 1)
  for (let i = route.length - 1; i >= 0; i--) {
    if (getLink(map, route[i], id)) return [...route.slice(0, i + 1), id]
  }
  return null
}

export type RouteCheck = {
  fuelUsed: number
  passengers: number
  arrived: boolean
  /** Parte dal Porto, usa solo collegamenti esistenti, arriva alla Boa e il carburante basta. */
  valid: boolean
}

export function checkRoute(map: FerryMap, route: string[]): RouteCheck {
  let fuelUsed = 0
  let passengers = 0
  let connected = route[0] === map.start
  for (let i = 1; i < route.length; i++) {
    const link = getLink(map, route[i - 1], route[i])
    if (!link) {
      connected = false
      break
    }
    fuelUsed += link.cost
    passengers += getStop(map, link.to).passengers
  }
  const arrived = connected && route.at(-1) === map.end
  return { fuelUsed, passengers, arrived, valid: arrived && fuelUsed <= map.fuel }
}

/** Tutte le rotte dal Porto alla Boa, anche quelle troppo care. */
export function allRoutes(map: FerryMap): string[][] {
  const explore = (route: string[]): string[][] =>
    route.at(-1) === map.end ? [route] : map.links.filter((l) => l.from === route.at(-1)).flatMap((l) => explore([...route, l.to]))
  return explore([map.start])
}

/** I gettoni di un passeggero, e quelli di ogni unità di carburante che avanza. */
export const TICKET = 10
export const FUEL_BACK = 7

/** Quanto rende una rotta; zero se non arriva alla Boa. */
export function coinsOf(map: FerryMap, route: string[]): number {
  const { valid, passengers, fuelUsed } = checkRoute(map, route)
  return valid ? passengers * TICKET + (map.fuel - fuelUsed) * FUEL_BACK : 0
}

/** Le rotte che arrivano con il carburante che c'è, da quella che rende di più. */
export const goodRoutes = (map: FerryMap) =>
  allRoutes(map)
    .map((route) => ({ route, coins: coinsOf(map, route), ...checkRoute(map, route) }))
    .filter((one) => one.valid)
    .sort((a, b) => b.coins - a.coins)

/** Il massimo delle sfide di prima, quando contavano solo i passeggeri. */
export const bestScore = (map: FerryMap) => Math.max(0, ...goodRoutes(map).map((one) => one.passengers))

// ---------------------------------------------------------------- I cinque viaggi

export type FerryLevel = FerryMap & { limitMs: number }
export type FerryData = { levels: FerryLevel[] }
/** Una rotta detta con la posizione delle fermate nella mappa, senza il Porto da cui si parte. */
export type Path = number[]
/** Per ogni viaggio: dopo quanti ms dal suo inizio si è salpati, e per dove. A tempo finito la rotta può essere a metà. */
export type FerryMove = { trips: [ms: number, path: Path][] }

export const LEVELS = 5
export const START_MS = 900
export const NEXT_MS = 2_200

export const routeOf = (map: FerryMap, path: Path) => [map.start, ...path.map((i) => map.stops[i]?.id ?? '')]
export const pathOf = (map: FerryMap, route: string[]): Path => route.slice(1).map((id) => map.stops.findIndex((s) => s.id === id))

export type Trip = RouteCheck & { level: number; route: string[]; ms: number; coins: number }
export type Play = {
  level: number
  /** Da quando corre il tempo di questo viaggio, e quando finisce: in ms dall'inizio della partita. */
  start: number
  end: number
  trips: Trip[]
  coins: number
  over: boolean
}

export const opening = (data: FerryData): Play => ({
  level: 0,
  start: START_MS,
  end: START_MS + data.levels[0]!.limitMs,
  trips: [],
  coins: 0,
  over: false,
})

/** Si salpa dopo tanti ms con questa rotta. null = non si può: a metà rotta si parte solo quando il tempo è finito. */
export function sail(data: FerryData, play: Play, ms: number, route: string[]): Play | null {
  const level = data.levels[play.level]
  if (!level || play.over || ms < 0 || ms > level.limitMs) return null
  const check = checkRoute(level, route)
  if (!check.valid && ms < level.limitMs) return null
  const coins = coinsOf(level, route)
  const done = { ...play, trips: [...play.trips, { level: play.level, route, ms, coins, ...check }], coins: play.coins + coins }
  const next = data.levels[play.level + 1]
  if (!next) return { ...done, over: true }
  const start = play.start + ms + NEXT_MS
  return { ...done, level: play.level + 1, start, end: start + next.limitMs }
}

/** Rifà tutta la partita. null = viaggi che non tornano. */
export function replay(data: FerryData, { trips }: FerryMove): Play | null {
  let play: Play | null = opening(data)
  for (const [ms, path] of trips) {
    const level: FerryLevel | undefined = data.levels[play.level]
    play = level ? sail(data, play, ms, routeOf(level, path)) : null
    if (!play) return null
  }
  return play
}

/** Più di così una partita non può durare: con un po' di margine. */
export const FERRY_LIMIT_MS = 4 * 60_000
export const NO_TRIPS: FerryMove = { trips: [] }

/** I gettoni, e a parità chi ci ha messo meno: al millesimo, così due partite uguali non capitano quasi mai. */
export function countCoins(data: FerryData, move: FerryMove) {
  const end = replay(data, move)
  if (!end) return null
  // I viaggi mai cominciati (partita interrotta) contano come tempo finito.
  const used = data.levels.reduce((sum, { limitMs }, i) => sum + (end.trips[i]?.ms ?? limitMs), 0)
  return { score: end.coins, tiebreak: Math.max(0, FERRY_LIMIT_MS - used) }
}
export const bestCoins = ({ levels }: FerryData) => levels.reduce((sum, level) => sum + (goodRoutes(level)[0]?.coins ?? 0), 0)

/** I viaggi tornano e non sono più veloci dell'orologio (con un po' di margine per la rete). */
export function acceptableFerry(data: FerryData, move: FerryMove, elapsedMs: number) {
  const played = START_MS + move.trips.reduce((sum, [ms], i) => sum + ms + (i ? NEXT_MS : 0), 0)
  return !!replay(data, move) && (!move.trips.length || played <= elapsedMs + 1_500)
}

const tripSchema = z.tuple([z.number().int().min(0).max(FERRY_LIMIT_MS), z.array(z.number().int().min(0).max(20)).max(8)])
export const ferryMoveSchema = z.strictObject({ trips: z.array(tripSchema).max(LEVELS) })

// ---------------------------------------------------------------- Le sfide di prima, con una mappa sola e senza tempo

export type OldFerryMove = { route: string[] }
export const oldFerryMoveSchema = z.strictObject({ route: z.array(z.string().max(20)).min(2).max(12) })
export const isOld = (data: FerryData | FerryMap): data is FerryMap => !('levels' in data)

/** Una sfida di prima diventa una partita con un viaggio solo. */
export const dataOf = (data: FerryData | FerryMap): FerryData =>
  isOld(data) ? { levels: [{ ...data, limitMs: FERRY_LIMIT_MS / 2 }] } : data
export const moveOf = (data: FerryData | FerryMap, move: FerryMove | OldFerryMove): FerryMove =>
  'route' in move ? { trips: [[0, pathOf(dataOf(data).levels[0]!, move.route)]] } : move

export function ferryOutcome(data: FerryData | FerryMap, move: FerryMove | OldFerryMove) {
  if (!('route' in move)) return countCoins(dataOf(data), move)
  if (!isOld(data)) return null
  const check = checkRoute(data, move.route)
  return check.valid ? { score: check.passengers, tiebreak: data.fuel - check.fuelUsed } : null
}
export const ferryBest = (data: FerryData | FerryMap) => (isOld(data) ? bestScore(data) : bestCoins(data))
export const ferryAccuracy = (data: FerryData | FerryMap, score: number) => accuracyOf(score, ferryBest(data))

// ---------------------------------------------------------------- Chi gioca per finta, per le prove

type Skill = {
  /** Quanto ci mette a provare una rotta. */
  look?: number
  /** Quante volte su dieci sbaglia i conti e scarta una rotta buona. */
  slip?: number
  /** Quanta parte del tempo è disposto a usare. */
  care?: number
  random?: () => number
}
/** Prova una rotta dopo l'altra e, quando ha guardato abbastanza, parte con la migliore che ha visto. */
export function playFerry(data: FerryData, { look = 2_600, slip = 0.1, care = 0.85, random = Math.random }: Skill = {}): FerryMove {
  return {
    trips: data.levels.map((level): FerryMove['trips'][number] => {
      const routes = allRoutes(level)
        .map((route) => ({ route, by: random() }))
        .sort((a, b) => a.by - b.by)
      let ms = 600
      let found: string[] | null = null
      for (const { route } of routes) {
        const next = ms + Math.round(look * (0.6 + 0.8 * random()))
        if (next > level.limitMs * care) break
        ms = next
        if (random() >= slip && coinsOf(level, route) > (found ? coinsOf(level, found) : 0)) found = route
      }
      return found ? [ms, pathOf(level, found)] : [level.limitMs, pathOf(level, routes[0]!.route.slice(0, 2))]
    }),
  }
}

/** Alcune partite valide, dalla perfetta alla vuota: per i dati di prova e i test. */
export const sampleFerryMoves = (data: FerryData): FerryMove[] => [
  { trips: data.levels.map((level): FerryMove['trips'][number] => [level.limitMs, pathOf(level, goodRoutes(level)[0]!.route)]) },
  playFerry(data),
  playFerry(data, { look: 5_000 }),
  NO_TRIPS,
]
