import { FREE, replay, TRAIL, type ConquestData, type ConquestMove, type Spot, type World } from '../../../../shared/conquest.ts'
import type { Picture } from './Plan.tsx'

/*
 * Il filmato della fine di una partita, per il risultato e per il confronto.
 */

/** Quanto è lungo il filmato della fine, e ogni quanti scatti c'è una figura. */
export const [CLIP_TICKS, CLIP_GAP] = [420, 3]
export type Clip = { frames: Picture[]; end: World }

/** Rifà la partita e tiene da parte le figure degli ultimi secondi. */
export function clipOf(data: ConquestData, move: ConquestMove): Clip {
  let ticks = 0
  replay(data, move, (w) => (ticks = w.tick))
  const frames: Picture[] = []
  let path: Spot[] = []
  /** Dov'era il nemico che ha spezzato la scia, e dov'era chi giocava. */
  let broken: Spot | null = null
  let caught: Spot = [0, 0]
  let since = 0
  let cells: Uint8Array | null = null
  let version = -1
  let before: Spot = [0, 0]
  const shoot = (w: World) => {
    if (version !== w.version || !cells) {
      // La scia si disegna a parte: qui contano solo pista e territorio.
      cells = w.cells.map((c) => (c === TRAIL ? FREE : c))
      version = w.version
    }
    const { coins, stars } = data.arenas[w.arena]!
    frames.push({
      arena: w.arena,
      cells,
      hero: broken ? caught : [w.x, w.y],
      path: [...path],
      broken,
      foes: w.foes.filter((f) => !f.caged).map(({ kind, x, y, vx, vy }) => ({ kind, x, y, vx, vy })),
      coins: coins.filter((_, i) => w.coins[i]),
      stars: stars.filter((_, i) => w.stars[i]),
    })
  }
  const world = replay(data, move, (w) => {
    const cut = w.news.find((n) => n.what === 'taglio')
    if (cut) {
      broken = [cut.x, cut.y]
      caught = before
      path.push(before)
      since = w.tick
    } else if (broken && w.tick - since > 24) {
      broken = null
      path = []
    }
    if (!cut && w.news.some((n) => n.what === 'fuori')) {
      broken = null
      path = [before]
    }
    if (!broken) {
      if (w.home) path = []
      else if (w.tick % 4 === 0) path.push([w.x, w.y])
    }
    before = [w.x, w.y]
    if (w.tick === ticks || (w.tick > ticks - CLIP_TICKS && w.tick % CLIP_GAP === 0)) shoot(w)
  })!
  if (!frames.length) shoot(world)
  return { frames, end: world }
}
