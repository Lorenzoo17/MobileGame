import type { CSSProperties, ReactNode } from 'react'
import type { DecorationId } from '../../../shared/achievements.ts'
import type { PlayerDto } from '../../../shared/api.ts'
import type { GroupColor } from '../../../shared/avatar.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Decoration } from '../../components/Decoration.tsx'
import { Motif } from '../../components/Motif.tsx'
import { GROUP_TINT } from '../../styles/theme.ts'
import styles from './Stall.module.css'

/** Quanti smerli ha il tendone: sempre questi, più larghi o più stretti con lo schermo. */
const SCALLOPS = 14
/** Una forma sola, dal bordo sinistro al destro: ripetendo un'immagine, Safari ne lascerebbe un pezzo tagliato in fondo. */
const EDGE = `M0 0H${SCALLOPS}${'a.5 1 0 0 1-1 0'.repeat(SCALLOPS)}z`

type Props = {
  name: string
  players: Pick<PlayerDto, 'id' | 'name' | 'avatar'>[]
  /** Se manca, il banco è ancora da aprire. */
  group?: { color: GroupColor; decoration?: DecorationId | null }
  /** A che punto è la sfida di oggi. */
  status: ReactNode
  /** Scritto sul bancone, accanto allo stato: il gioco di oggi, i gettoni. */
  children?: ReactNode
  /** Tocca a chi guarda: ogni tanto gli amici saltellano per chiamarlo. */
  lively?: boolean
}

/** Un gruppo, come un banco della fiera: tendone con il nome, amici dietro al bancone e davanti la sfida di oggi. */
export function Stall({ name, players, group, status, children, lively }: Props) {
  const style = group && ({ '--tint': GROUP_TINT[group.color] } as CSSProperties)
  return (
    <div className={styles.stall} style={style}>
      <div className={styles.awning} data-decoration={group?.decoration ?? undefined}>
        {group && <Motif color={group.color} />}
        {group && <Decoration id={group.decoration ?? null} compact />}
        <h2 className={styles.name}>{name}</h2>
        <svg className={styles.edge} viewBox={`0 0 ${SCALLOPS} 1`} preserveAspectRatio="none" aria-hidden="true">
          <path d={EDGE} />
        </svg>
      </div>
      <ul className={lively ? `${styles.inside} ${styles.lively}` : styles.inside}>
        {players.map((player, i) => (
          <li key={player.id} style={{ '--i': i } as CSSProperties}>
            <Avatar avatar={player.avatar} label={player.name || undefined} />
          </li>
        ))}
      </ul>
      <div className={styles.counter}>
        {children && <div className={styles.text}>{children}</div>}
        {status}
      </div>
    </div>
  )
}
