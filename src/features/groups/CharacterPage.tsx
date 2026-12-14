import type { AvatarDto } from '../../../shared/api.ts'
import { AVATAR_COLORS, AVATAR_SHAPES } from '../../../shared/avatar.ts'
import { useUpdateProfile } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { FormError } from '../../components/FormError.tsx'
import { BackBar, Page } from '../../components/Page.tsx'
import { AVATAR_FILL, edgeOf } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/RequireUser.tsx'
import styles from './CharacterPage.module.css'
import { useOpenGroup } from './GroupLayout.tsx'

/** Il personaggio è lo stesso in tutti i gruppi. */
export function CharacterPage() {
  const me = useCurrentUser()
  const update = useUpdateProfile()
  const group = useOpenGroup()

  // Mentre il server salva mostriamo già la scelta fatta.
  const avatar = update.isPending ? update.variables.avatar : me.avatar
  const change = (part: Partial<AvatarDto>) => update.mutate({ avatar: { ...avatar, ...part } })

  return (
    <Page>
      <BackBar to={`/gruppi/${group.id}/profilo`} label="Torna al profilo" title="Il tuo personaggio" />
      <div className={styles.hero}>
        <Avatar avatar={avatar} size={168} />
      </div>

      <section className={styles.section} aria-labelledby="personaggio">
        <h2 id="personaggio">Personaggio</h2>
        <div className={styles.options}>
          {AVATAR_SHAPES.map((shape) => (
            <button
              key={shape}
              type="button"
              className={styles.option}
              aria-label={shape}
              aria-pressed={avatar.shape === shape}
              onClick={() => change({ shape })}
            >
              <Avatar avatar={{ ...avatar, shape }} />
            </button>
          ))}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="colore">
        <h2 id="colore">Colore</h2>
        <div className={`${styles.options} ${styles.colors}`}>
          {AVATAR_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              className={styles.option}
              aria-label={color}
              aria-pressed={avatar.color === color}
              onClick={() => change({ color })}
            >
              <span className={styles.dot} style={{ background: AVATAR_FILL[color], borderColor: edgeOf(AVATAR_FILL[color]) }} />
            </button>
          ))}
        </div>
      </section>
      <FormError message={update.error?.message} />
    </Page>
  )
}
