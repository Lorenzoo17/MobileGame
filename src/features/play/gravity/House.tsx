import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { HIGH, type GravityData } from '../../../../shared/gravity.ts'
import { faceOf, silhouetteOf } from '../../../components/Avatar.tsx'
import css from './House.module.css'
import { INK, paint, type Picture, type Trail, type View } from './paint.ts'

/** Ridisegna senza passare da React. flip: 1 dritto, -1 a testa in giù, in mezzo mentre si gira. */
export type Draw = (picture: Picture, trail?: Trail, flip?: number) => void

/** Quanto è largo chi corre, in metri, e di quanto sta su per far vedere le gambe. */
const [SIZE, LEGS] = [1.02, 0.13]
/** Durante la partita: almeno 10 metri in larghezza, e tutto il corridoio con un po' di bordo sopra e sotto. */
const playing = (wide: number, high: number): View => {
  const tall = Math.max(HIGH + 3.4, (10.2 * high) / wide)
  return { tall, middle: HIGH / 2, behind: Math.max(1.8, ((wide * tall) / high) * 0.18) }
}

type Props = {
  data: GravityData
  picture: Picture
  color: string
  shape: AvatarShape
  label: string
  /** Per i riquadri piccoli: cosa inquadrare. Senza, l'inquadratura della partita. */
  view?: View
  /** Quanto ingrandire chi corre: negli schemini si vedrebbe appena. */
  big?: number
  draw?: Ref<Draw>
}
/** Un pezzo di casa: la tela, e sopra chi corre. */
export function House({ data, picture, color, shape, label, view, big = 1, draw }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const hero = useRef<HTMLDivElement>(null)
  const show: Draw = (it, trail, flip = it.down) => {
    if (!canvas.current || !hero.current) return
    const { clientWidth: wide, clientHeight: high } = canvas.current
    const at = paint(canvas.current, data, it, view ?? playing(wide, high), color, trail)
    if (!at) return
    const size = (SIZE * big * at.unit) / 100
    const top = at.top - it.down * LEGS * at.unit * big
    // Capovolgendosi si gira su sé stesso: da dritto a sottosopra passa di taglio.
    const lean = it.over && it.over !== 'arrivo' ? 'rotate(-24deg)' : it.stands ? '' : `rotate(${-7 * it.down}deg)`
    hero.current.style.transform = `translate(${at.left.toFixed(2)}px, ${top.toFixed(2)}px) scale(${size.toFixed(4)}, ${(size * flip).toFixed(4)}) ${lean}`
  }
  useImperativeHandle(draw, () => show)
  // I riquadri fermi si ridisegnano quando cambia la figura o la misura.
  useLayoutEffect(() => {
    show(picture)
    const watch = new ResizeObserver(() => show(picture))
    watch.observe(canvas.current!)
    return () => watch.disconnect()
  }, [data, picture, color, view]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={css.house} role="img" aria-label={label}>
      <canvas ref={canvas} className={css.canvas} />
      <div ref={hero} className={css.hero}>
        <svg viewBox="-10 -10 120 120" width="120" height="120" aria-hidden="true">
          <g fill={INK} stroke={INK} strokeWidth="13" strokeLinejoin="round">
            {silhouetteOf(shape)}
          </g>
          <g fill={color}>{silhouetteOf(shape)}</g>
          {faceOf(shape)}
        </svg>
      </div>
    </div>
  )
}
