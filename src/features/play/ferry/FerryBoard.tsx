import { lazy, Suspense, useMemo, type CSSProperties } from 'react'
import { checkRoute, getLink, getStop, tapStop, type FerryLink, type FerryMap, type FerryStop } from '../../../../shared/ferry.ts'
import { useSize } from '../../../lib/useSize.ts'
import { SceneBoundary } from '../scene/SceneBoundary.tsx'
import styles from './FerryBoard.module.css'
import type { Voyage } from './FerryScene.tsx'
import { createProjection, dockOf, landOf, spreadOut } from './layout.ts'

const FerryScene = lazy(() => import('./FerryScene.tsx'))

const COST_CLASS = { next: styles.costNext, tooFar: styles.costTooFar, ahead: '', off: styles.costOff }

type Props = {
  map: FerryMap
  /** La prima rotta è quella principale. */
  voyages: Voyage[]
  /** Se manca, la mappa si guarda soltanto. */
  onTap?: (stopId: string) => void
  /** Le barche partono dal Porto e rifanno il viaggio. */
  replay?: boolean
  className?: string
}

const isEnd = (map: FerryMap, stop: FerryStop) => stop.id === map.start || stop.id === map.end

/** Le fermate ancora davanti, compresa quella di partenza. */
function stopsAhead(map: FerryMap, from: string, found = new Set<string>()): Set<string> {
  if (found.has(from)) return found
  found.add(from)
  for (const link of map.links) if (link.from === from) stopsAhead(map, link.to, found)
  return found
}

/**
 * next: si può prendere adesso. tooFar: parte da qui, ma il carburante non basta.
 * ahead: più avanti sulla strada. off: da qui non ci si arriva.
 */
type LinkState = 'next' | 'tooFar' | 'ahead' | 'off'

/**
 * Tre strati: rotte in SVG, isole e barche in 3D, numeri e tocchi in HTML.
 * Se il 3D non parte, il gioco resta completo con gli altri due.
 */
export function FerryBoard({ map: given, voyages, onTap, replay = false, className }: Props) {
  const { ref, size } = useSize<HTMLDivElement>()
  const map = useMemo(() => (size ? spreadOut(given, size) : given), [given, size])
  const view = useMemo(() => size && createProjection(map, size), [map, size])
  /** Con la mappa piccola rimpiccioliscono un po' anche i numeri. */
  const small = view ? Math.max(0.8, Math.min(1, view.zoom / 40)) : 1
  const main = voyages[0]?.route ?? []
  const last = main.at(-1)
  const ahead = useMemo(() => (onTap && last ? stopsAhead(map, last) : new Set<string>()), [map, last, onTap !== undefined])
  const fuelLeft = map.fuel - checkRoute(map, main).fuelUsed

  const stateOf = ({ from, cost }: FerryLink): LinkState => {
    if (!ahead.has(from)) return 'off'
    if (from !== last) return 'ahead'
    return cost <= fuelLeft ? 'next' : 'tooFar'
  }

  /** Due rotte sullo stesso tratto corrono affiancate. */
  const shiftOf = (index: number) => (voyages.length > 1 ? (index === 0 ? -5 : 5) : 0)
  const uses = (from: string, to: string) =>
    voyages.some(({ route }) => route.some((id, i) => id === from && route[i + 1] === to))

  return (
    <div ref={ref} className={className ? `${styles.board} ${className}` : styles.board} style={{ '--small': small } as CSSProperties}>
      {view && (
        <>
          <svg className={styles.layer} aria-hidden="true">
            {map.links.map((link) => {
              const { from, to } = link
              const a = view.toScreen(dockOf(map, getStop(map, from)))
              const b = view.toScreen(dockOf(map, getStop(map, to)))
              return (
                <line key={`${from}-${to}`} className={styles[stateOf(link)]} x1={a.left} y1={a.top} x2={b.left} y2={b.top} />
              )
            })}
            {voyages.map(({ id, route, color }, i) => {
              const points = route
                .map((stopId) => view.toScreen(dockOf(map, getStop(map, stopId))))
                .map(({ left, top }) => `${left + shiftOf(i)},${top}`)
                .join(' ')
              return (
                <g key={id}>
                  <polyline className={styles.casing} points={points} />
                  <polyline className={styles.route} points={points} stroke={color} />
                </g>
              )
            })}
            {map.stops.map((stop) => {
              const { left, top } = view.toScreen(dockOf(map, stop))
              return <circle key={stop.id} className={styles.dock} cx={left} cy={top} r="6" />
            })}
          </svg>

          <div className={styles.layer} aria-hidden="true">
            <SceneBoundary>
              <Suspense>
                <FerryScene map={map} voyages={voyages} zoom={view.zoom} fromStart={replay} shiftOf={shiftOf} />
              </Suspense>
            </SceneBoundary>
          </div>

          {map.links.map((link) => {
            const { from, to, cost } = link
            const costClass = uses(from, to) ? styles.costUsed : COST_CLASS[stateOf(link)]
            const a = view.toScreen(dockOf(map, getStop(map, from)))
            const b = view.toScreen(dockOf(map, getStop(map, to)))
            const style = { left: (a.left + b.left) / 2, top: (a.top + b.top) / 2 }
            return (
              <span key={`${from}-${to}`} aria-hidden="true" style={style} className={`${styles.cost} ${costClass}`}>
                {cost}
              </span>
            )
          })}

          {map.stops.map((stop) => {
            const dock = view.toScreen(dockOf(map, stop))
            const land = view.toScreen(landOf(map, stop), 0.1)
            const aboard = voyages.some(({ route }) => route.includes(stop.id))
            const reachable = onTap !== undefined && tapStop(map, main, stop.id) !== null
            const nextLink = last === undefined || aboard ? undefined : getLink(map, last, stop.id)
            const isNext = reachable && nextLink !== undefined && nextLink.cost <= fuelLeft
            const label = isEnd(map, stop) ? stop.name : `${stop.name}, ${stop.passengers} ${stop.passengers === 1 ? 'passeggero' : 'passeggeri'}`

            // L'area da toccare copre insieme isola e attracco.
            const area: CSSProperties = {
              left: (dock.left + land.left) / 2,
              top: (dock.top + land.top) / 2,
              width: Math.abs(dock.left - land.left) + view.zoom * 0.95,
              height: Math.abs(dock.top - land.top) + view.zoom * 0.95,
            }
            const badge: CSSProperties = {
              left: `calc(50% + ${(land.left - dock.left) / 2}px)`,
              top: `calc(50% + ${(land.top - dock.top) / 2 + view.zoom * 0.16}px)`,
            }
            const badgeClass = [isEnd(map, stop) ? styles.place : styles.passengers, aboard && styles.aboard, onTap && !aboard && !ahead.has(stop.id) && styles.behind, isNext && styles.invite]
            return (
              <button
                key={stop.id}
                type="button"
                className={styles.stop}
                style={area}
                disabled={!onTap}
                data-sound="none"
                aria-disabled={onTap ? !reachable : undefined}
                aria-pressed={onTap ? aboard : undefined}
                aria-label={isNext ? `${label}, costa ${nextLink.cost} di carburante` : label}
                onClick={() => onTap?.(stop.id)}
              >
                <span className={badgeClass.filter(Boolean).join(' ')} style={badge}>
                  {isEnd(map, stop) ? stop.name : stop.passengers}
                </span>
              </button>
            )
          })}
        </>
      )}
    </div>
  )
}
