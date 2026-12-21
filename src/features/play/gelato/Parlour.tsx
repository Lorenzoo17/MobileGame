import type { AvatarDto } from '../../../../shared/api.ts'
import { EXIT_TICKS, INGREDIENTS, matching, PLACES, SPLAT_TICKS, type GelatoData, type Shop } from '../../../../shared/gelato.ts'
import { Avatar } from '../../../components/Avatar.tsx'
import { Cone, INGREDIENT_NAME, orderText, Tub } from './Cone.tsx'
import css from './Parlour.module.css'

/*
 * La gelateria vista da chi serve: i clienti di là dal banco con la loro nuvoletta, il cono in mano,
 * e le vaschette in basso, dove stanno i pollici.
 */

export type Guest = { avatar: AvatarDto; name?: string }

const POINTS_TICKS = 55

type Props = {
  data: GelatoData
  shop: Shop
  /** Chi è il cliente numero n. */
  guestOf: (n: number) => Guest
  /** Tocca una vaschetta; senza, il banco è solo da guardare. */
  onTap?: (ingredient: number) => void
  /** La vaschetta da toccare, per chi comincia. */
  hint?: number | null
}

export function Parlour({ data, shop, guestOf, onTap, hint = null }: Props) {
  const wanted = shop.hand.length ? matching(data, shop) : []
  const recent = shop.gone.slice(-PLACES)
  const splat = shop.splat && shop.tick < shop.splat.at + SPLAT_TICKS ? shop.splat : null
  return (
    <div className={css.parlour}>
      <div className={css.queue}>
        {Array.from({ length: PLACES }, (_, place) => {
          const here = shop.queue.find((w) => w.place === place)
          const left = recent.findLast((g) => g.place === place && shop.tick < g.at + Math.max(EXIT_TICKS, POINTS_TICKS))
          return (
            <div key={place} className={css.place}>
              {left && shop.tick < left.at + EXIT_TICKS && !here && (
                <div key={`via-${left.n}`} className={`${css.guest} ${left.points ? css.happy : css.sad}`} aria-hidden="true">
                  <div className={css.face}>
                    <Avatar avatar={guestOf(left.n).avatar} />
                    {left.points > 0 && <Cone order={data.customers[left.n]!.order} className={css.gift} />}
                  </div>
                </div>
              )}
              {left && (
                <span key={`punti-${left.n}`} className={left.points ? css.points : `${css.points} ${css.bad}`}>
                  {left.points ? `+${left.points}` : 'Uffa!'}
                </span>
              )}
              {here && (
                <Client
                  key={here.n}
                  guest={guestOf(here.n)}
                  order={data.customers[here.n]!.order}
                  left={(here.until - shop.tick) / data.customers[here.n]!.patience}
                  chosen={wanted.includes(here)}
                />
              )}
            </div>
          )
        })}
      </div>

      <div className={css.counter}>
        <div className={css.hand}>
          {splat ? (
            <>
              <Cone key={splat.at} order={splat.cone} room={4} className={css.falling} />
              <p className={css.splat}>Splat!</p>
            </>
          ) : (
            <Cone order={shop.hand} room={4} label={shop.hand.length ? `In mano: ${orderText(shop.hand)}` : 'Un cono vuoto'} />
          )}
        </div>
        <div className={css.tubs} data-sound="none">
          {INGREDIENTS.map((kind, i) => (
            <button
              key={kind}
              type="button"
              className={hint === i ? `${css.tub} ${css.hint}` : css.tub}
              aria-label={INGREDIENT_NAME[kind]}
              // Il dito conta appena tocca, senza aspettare che si alzi; il clic serve solo alla tastiera.
              onPointerDown={() => onTap?.(i)}
              onClick={(event) => event.detail === 0 && onTap?.(i)}
            >
              <Tub kind={kind} />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Chi aspetta: la nuvoletta con il gelato, la pazienza che cala, la faccia. */
function Client({ guest, order, left, chosen = false }: { guest: Guest; order: number[]; left: number; chosen?: boolean }) {
  const mood = left < 0.28 ? css.angry : left < 0.55 ? css.restless : ''
  return (
    <div className={`${css.guest} ${css.enter} ${mood}`} role="img" aria-label={`${guest.name ?? 'Un cliente'} vuole ${orderText(order)}`}>
      <div className={chosen ? `${css.bubble} ${css.chosen}` : css.bubble}>
        <Cone order={order} />
        <span className={css.patience}>
          <i style={{ width: `${Math.max(0, left) * 100}%` }} />
        </span>
      </div>
      <div className={css.face}>
        <Avatar avatar={guest.avatar} />
      </div>
    </div>
  )
}
