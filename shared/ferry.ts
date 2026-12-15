/**
 * Regole de "L'ultimo traghetto", usate identiche da client (per mostrare) e server (per verificare).
 * La mappa è a file: si parte dal Porto, fila 0, e ogni collegamento porta alla fila successiva.
 */
import { z } from 'zod'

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

export const getLink = (map: FerryMap, from: string, to: string) =>
  map.links.find((l) => l.from === from && l.to === to)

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
    route.at(-1) === map.end
      ? [route]
      : map.links.filter((l) => l.from === route.at(-1)).flatMap((l) => explore([...route, l.to]))
  return explore([map.start])
}

export const bestScore = (map: FerryMap) =>
  Math.max(0, ...allRoutes(map).map((route) => checkRoute(map, route)).filter((c) => c.valid).map((c) => c.passengers))

/**
 * Mappa per la prova libera, uguale per tutti. Riprende quella di pagina 7 del PDF,
 * con un tratto più caro (Mercato → Boa) così si capisce subito che il carburante può finire.
 */
export const PRACTICE_MAP: FerryMap = {
  fuel: 5,
  start: 'porto',
  end: 'boa',
  stops: [
    { id: 'porto', name: 'Porto', passengers: 0, row: 0, column: 0 },
    { id: 'faro', name: 'Faro', passengers: 2, row: 1, column: -1 },
    { id: 'spiaggia', name: 'Spiaggia', passengers: 1, row: 1, column: 1 },
    { id: 'mercato', name: 'Mercato', passengers: 5, row: 2, column: -1 },
    { id: 'cantiere', name: 'Cantiere', passengers: 4, row: 2, column: 1 },
    { id: 'boa', name: 'Boa', passengers: 0, row: 3, column: 0 },
  ],
  links: [
    { from: 'porto', to: 'faro', cost: 1 },
    { from: 'porto', to: 'spiaggia', cost: 1 },
    { from: 'faro', to: 'mercato', cost: 2 },
    { from: 'faro', to: 'cantiere', cost: 3 },
    { from: 'spiaggia', to: 'cantiere', cost: 2 },
    { from: 'mercato', to: 'boa', cost: 3 },
    { from: 'cantiere', to: 'boa', cost: 1 },
  ],
}

/** La mossa: le fermate toccate, dal Porto alla Boa. */
export const ferryMoveSchema = z.strictObject({ route: z.array(z.string().max(20)).min(2).max(12) })
export type FerryMove = z.infer<typeof ferryMoveSchema>
