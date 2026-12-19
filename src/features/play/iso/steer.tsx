import { Pointer } from 'lucide-react'
import { useEffect, useRef, type PointerEvent, type RefObject } from 'react'
import { project, pts, type Vec3 } from './Solid.tsx'
import css from './steer.module.css'

/*
 * I comandi dei giochi a caselle (Rullo di colore, Trenino a gettoni): si trascina il dito nella direzione voluta,
 * o si tocca da quella parte. Niente pulsanti: le direzioni possibili sono frecce disegnate sulle caselle.
 */

export type Dir = 'N' | 'S' | 'E' | 'W'

/** Quanto si deve trascinare perché valga una mossa, in pixel. */
const SWIPE = 22
const KEYS: Record<string, Dir> = { ArrowUp: 'N', ArrowRight: 'E', ArrowDown: 'S', ArrowLeft: 'W' }

const quarter = (vx: number, vy: number): Dir => (vx >= 0 ? (vy >= 0 ? 'E' : 'N') : vy >= 0 ? 'S' : 'W')

/**
 * In isometria ogni direzione cade in un quarto dello schermo: est in basso a destra, sud in basso a sinistra.
 * Chi trascina quasi dritto (in su, di lato) ne indica due: la seconda serve quando la prima non si può fare.
 */
export function towards(vx: number, vy: number): Dir[] {
  const dir = quarter(vx, vy)
  if (Math.abs(vy) < 0.14 * Math.abs(vx)) return [dir, quarter(vx, vy >= 0 ? -1 : 1)]
  if (Math.abs(vx) < 0.27 * Math.abs(vy)) return [dir, quarter(vx >= 0 ? -1 : 1, vy)]
  return [dir]
}

type Options = {
  svg: RefObject<SVGSVGElement | null>
  /** Da dove si misura un tocco: il pezzo che si muove. */
  from: () => Vec3
  /** Le direzioni indicate, dalla più probabile. */
  go: (dirs: Dir[]) => void
}

/** Un gesto, una mossa; la mossa parte appena il dito si è spostato abbastanza. Al computer valgono anche i tasti freccia. */
export function useSteer(options: Options) {
  const latest = useRef(options)
  latest.current = options
  const down = useRef<{ id: number; x: number; y: number } | null>(null)

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const dir = KEYS[event.key]
      if (!dir || event.repeat) return
      event.preventDefault()
      latest.current.go([dir])
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])

  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (down.current) return
      event.currentTarget.setPointerCapture(event.pointerId)
      down.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (down.current?.id !== event.pointerId) return
      const [vx, vy] = [event.clientX - down.current.x, event.clientY - down.current.y]
      if (Math.hypot(vx, vy) < SWIPE) return
      down.current = null
      latest.current.go(towards(vx, vy))
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if (down.current?.id !== event.pointerId) return
      down.current = null
      const matrix = latest.current.svg.current?.getScreenCTM()
      if (!matrix) return
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
      const [cx, cy] = project(latest.current.from())
      const [vx, vy] = [point.x - cx, point.y - cy]
      // Proprio sopra il pezzo non indica nessuna direzione.
      if (Math.hypot(vx, vy) < 2.5) return
      latest.current.go(towards(vx, vy))
    },
    onPointerCancel: (event: PointerEvent<HTMLElement>) => {
      if (down.current?.id === event.pointerId) down.current = null
    },
  }
}

const AHEAD: Record<Dir, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }
/** Una freccia larga, sdraiata sulla casella: avanti, e di lato. */
const ARROW: [number, number][] = [
  [0.34, 0],
  [-0.02, 0.32],
  [-0.02, 0.13],
  [-0.3, 0.13],
  [-0.3, -0.13],
  [-0.02, -0.13],
  [-0.02, -0.32],
]

/** Le frecce sulle caselle dove si può andare. late: compaiono solo se chi gioca si ferma a pensare. */
export function Arrows({ at, late = false }: { at: { dir: Dir; x: number; y: number }[]; late?: boolean }) {
  return (
    <g className={late ? `${css.arrows} ${css.late}` : css.arrows} aria-hidden="true">
      {at.map(({ dir, x, y }) => {
        const [ax, ay] = AHEAD[dir]
        return <polygon key={dir} points={pts(ARROW.map(([f, s]): Vec3 => [x + f * ax - s * ay, y + f * ay + s * ax, 0]))} />
      })}
    </g>
  )
}

/** Come si comanda, in due parole: si vede finché non si fa la prima mossa. */
export const SteerHint = () => (
  <span className={css.hint}>
    <Pointer className={css.finger} size={26} strokeWidth={2.4} aria-hidden="true" />
    <span>
      <b>Trascina</b> o <b>tocca</b> una freccia
    </span>
  </span>
)
