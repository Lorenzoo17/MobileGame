import { BODY, fly, type Flight, type SwingData, type SwingMove } from '../../../../shared/swing.ts'
import { leanOf } from './look.ts'
import type { Picture } from './Side.tsx'

/*
 * Il filmato della fine di un volo, per il risultato e per il confronto.
 */

/** Quanto è lungo, e ogni quanti scatti c'è una figura. */
export const [CLIP_TICKS, CLIP_GAP] = [360, 2]
export type Clip = { frames: Picture[]; end: Flight }

export function clipOf(data: SwingData, move: SwingMove): Clip {
  const end = fly(data, move)!
  const frames: Picture[] = []
  let [lean, before] = [0, 0]
  const shoot = (f: Flight) =>
    frames.push({
      x: f.x,
      y: f.y,
      lean: f.over && f.y <= BODY ? 0 : lean,
      hook: f.hook,
      tick: f.tick,
      popped: f.popped,
      down: f.over && f.y <= BODY,
    })
  fly(data, move, (f) => {
    lean = leanOf(data, f, before, lean)
    before = f.spin
    if (f.over || (f.tick > end.tick - CLIP_TICKS && f.tick % CLIP_GAP === 0)) shoot(f)
  })
  if (!frames.length) shoot(end)
  return { frames, end }
}
