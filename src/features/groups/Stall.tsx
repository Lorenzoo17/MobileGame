import type { CSSProperties, ReactNode } from 'react'
import type { PlayerDto } from '../../../shared/api.ts'
import type { GroupColor } from '../../../shared/avatar.ts'
import type { DecorationId } from '../../../shared/achievements.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Decoration } from '../../components/Decoration.tsx'
import { Motif } from '../../components/Motif.tsx'
import { awningName, GROUP_TINT } from '../../styles/theme.ts'
import styles from './Stall.module.css'

type Props = {
  name: string
  players: Pick<PlayerDto, 'id' | 'name' | 'avatar'>[]
  /** Se mancano, il banco è ancora da aprire. */
  group?: { id: string; color: GroupColor; decoration?: DecorationId | null }
  /** Cosa c'è scritto sul bancone. */
  children: ReactNode
}

/** Un banco della fiera: tendone con il nome, amici dietro al bancone, e davanti a che punto è la sfida. */
export function Stall({ name, players, group, children }: Props) {
  const style = group && { '--tint': GROUP_TINT[group.color], viewTransitionName: awningName(group.id) }
  return (
    <div className={styles.stall}>
      <div className={styles.awning} style={style as CSSProperties} data-decoration={group?.decoration ?? undefined}>
        {group && <Motif color={group.color} />}
        {group && <Decoration id={group.decoration ?? null} compact />}
        <h2 className={styles.name}>{name}</h2>
      </div>
      <ul className={styles.inside}>
        {players.map((player) => (
          <li key={player.id}>
            <Avatar avatar={player.avatar} label={player.name} />
          </li>
        ))}
      </ul>
      <div className={styles.counter}>{children}</div>
    </div>
  )
}
