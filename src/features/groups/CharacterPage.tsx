import { useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import { memberSchema, type AvatarDto, type GroupDto } from '../../../shared/api.ts'
import { AVATAR_COLORS, AVATAR_SHAPES } from '../../../shared/avatar.ts'
import { useGroups, useRenameMe, useUpdateProfile } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Button } from '../../components/Button.tsx'
import { FormError } from '../../components/FormError.tsx'
import { BackBar, Page } from '../../components/Page.tsx'
import { LinkRow, Rows, Swatch } from '../../components/Rows.tsx'
import { TextField } from '../../components/TextField.tsx'
import { AVATAR_FILL, edgeOf } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { backFrom } from '../profile/PlayerLink.tsx'
import styles from './CharacterPage.module.css'
import { useMaybeOpenGroup } from './GroupLayout.tsx'

/** Il nome vale solo nel gruppo aperto. */
function NameHere({ group }: { group: GroupDto }) {
  const me = useCurrentUser()
  const rename = useRenameMe(group.id)
  const current = group.members.find((m) => m.id === me.id)?.name ?? ''
  const [name, setName] = useState(current)
  const [invalid, setInvalid] = useState<string>()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const input = memberSchema.safeParse({ name })
    setInvalid(input.error?.issues[0].message)
    if (input.success) rename.mutate(input.data, { onSuccess: () => setName(input.data.name) })
  }

  return (
    <form className={styles.section} noValidate onSubmit={submit}>
      <TextField
        label={`Il tuo nome in ${group.name}`}
        value={name}
        onChange={(e) => {
          setName(e.target.value)
          setInvalid(undefined)
          rename.reset()
        }}
        error={invalid ?? rename.error?.message}
        maxLength={16}
        enterKeyHint="done"
      />
      {rename.isSuccess && <p role="status">Fatto: qui ora ti chiami {current}.</p>}
      {name.trim() !== current && (
        <Button type="submit" disabled={rename.isPending}>
          Salva il nome
        </Button>
      )}
    </form>
  )
}

/** Fuori dai gruppi: come ci si chiama in ognuno. */
function NamesEverywhere() {
  const me = useCurrentUser()
  const { data: groups } = useGroups()
  if (!groups?.length) return null
  return (
    <section className={styles.section} aria-labelledby="nomi">
      <h2 id="nomi">Il tuo nome nei gruppi</h2>
      <Rows plain>
        {groups.map((group) => (
          <LinkRow
            key={group.id}
            to={`/gruppi/${group.id}/personaggio`}
            state={{ back: '/personaggio' }}
            icon={<Swatch color={group.color} />}
            label={group.members.find((m) => m.id === me.id)?.name ?? ''}
            detail={group.name}
          />
        ))}
      </Rows>
    </section>
  )
}

/** Nome e personaggio. Il nome può cambiare da un gruppo all'altro, il personaggio è lo stesso ovunque. */
export function CharacterPage() {
  const me = useCurrentUser()
  const update = useUpdateProfile()
  const group = useMaybeOpenGroup()
  const back = backFrom(useLocation().state, '/') ?? (group ? `/gruppi/${group.id}/profilo` : '/profilo')

  // Mentre il server salva mostriamo già la scelta fatta.
  const avatar = update.isPending ? update.variables.avatar : me.avatar
  const change = (part: Partial<AvatarDto>) => update.mutate({ avatar: { ...avatar, ...part } })

  return (
    <Page>
      <BackBar to={back} label="Torna indietro" title="Il tuo aspetto" />
      <div className={styles.hero}>
        <Avatar avatar={avatar} size={132} />
      </div>

      {group ? <NameHere group={group} /> : <NamesEverywhere />}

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
