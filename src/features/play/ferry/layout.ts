import type { FerryMap, FerryStop } from '../../../../shared/ferry.ts'

/**
 * Geometria comune ai tre strati della mappa: linee SVG, scena 3D e pulsanti HTML.
 * La telecamera è ortografica e inclinata, quindi la proiezione è una semplice formula
 * e i tre strati combaciano senza doversi parlare.
 */
const TILT = (55 * Math.PI) / 180
const ROW_GAP = 2.05
const WIDTH_UNITS = 6.8
const CAMERA_DISTANCE = 30

export const CAMERA_POSITION: [number, number, number] = [
  0,
  Math.sin(TILT) * CAMERA_DISTANCE,
  Math.cos(TILT) * CAMERA_DISTANCE,
]

export type Point = { x: number; z: number }
export type Size = { width: number; height: number }

/** Punto di attracco: qui si incontrano i collegamenti e si ferma la barca. */
export function dockOf(map: FerryMap, stop: FerryStop): Point {
  const lastRow = Math.max(...map.stops.map((s) => s.row))
  return { x: stop.column, z: (lastRow / 2 - stop.row) * ROW_GAP }
}

/** L'isola sta accanto all'attracco, dove non passano rotte. */
export function landOf(map: FerryMap, stop: FerryStop): Point {
  const { x, z } = dockOf(map, stop)
  if (stop.id === map.start) return { x, z: z + 0.8 }
  if (stop.id === map.end) return { x, z: z - 0.75 }
  return { x: x + (stop.column < 0 ? -0.72 : 0.72), z }
}

/** Sui telefoni bassi la mappa è piccola: si allargano le colonne per usare il posto ai lati. */
export function spreadOut(map: FerryMap, size: Size): FerryMap {
  if (!size.width || !size.height) return map
  const side = size.width / createProjection(map, size).zoom / 2
  const spread = Math.min(1.45, (side - 1.4) / 2)
  return spread <= 1 ? map : { ...map, stops: map.stops.map((stop) => ({ ...stop, column: stop.column * spread })) }
}

export function createProjection(map: FerryMap, { width, height }: Size) {
  const lastRow = Math.max(...map.stops.map((s) => s.row))
  const heightUnits = (lastRow * ROW_GAP + 3.1) * Math.sin(TILT)
  /** Pixel per unità. */
  const zoom = Math.min(width / WIDTH_UNITS, height / heightUnits, 76)
  return {
    zoom,
    toScreen: ({ x, z }: Point, up = 0) => ({
      left: width / 2 + x * zoom,
      top: height / 2 + (z * Math.sin(TILT) - up * Math.cos(TILT)) * zoom,
    }),
  }
}
