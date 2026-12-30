import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { MAX_GROUP_MEMBERS, memberSchema } from '../../../shared/api.ts'
import { useAcceptInvite, useInvite } from '../../api/hooks.ts'
import { AvatarPile } from '../../components/AvatarPile.tsx'
import { Button, ButtonLink } from '../../components/Button.tsx'
import { BackBar, BottomActions, LoadError, Loading, Page, PageForm } from '../../components/Page.tsx'
import { TextField } from '../../components/TextField.tsx'
import { useGroupTheme } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import styles from './InvitePage.module.css'

export function InvitePage() {
  const me = useCurrentUser()
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const { data: invite, error, refetch } = useInvite(code)
  const accept = useAcceptInvite()
  const [name, setName] = useState(me.lastName ?? '')
  const [invalid, setInvalid] = useState<string>()
  useGroupTheme(invite?.color)

  if (!invite) {
    return (
      <Page>
        <BackBar to="/" label="Torna ai gruppi" />
        {error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />}
      </Page>
    )
  }

  const join = (event: FormEvent) => {
    event.preventDefault()
    const input = memberSchema.safeParse({ name })
    setInvalid(input.error?.issues[0].message)
    if (!input.success) return
    accept.mutate(
      { code, ...input.data },
      { onSuccess: (group) => navigate(`/gruppi/${group.id}`, { replace: true, viewTransition: true }) },
    )
  }
  const canJoin = !invite.alreadyMember && !invite.full

  return (
    <Page>
      <BackBar to="/" label="Torna ai gruppi" />
      <div className={styles.invite}>
        <p>
          <strong>{invite.ownerName}</strong> ti invita in
        </p>
        <h1 className={styles.name}>{invite.groupName}</h1>
        <AvatarPile players={invite.members} size={56} />
      </div>
      {canJoin ? (
        <PageForm onSubmit={join}>
          <TextField
            label="Come ti chiami qui?"
            placeholder="Il nome che vedranno gli amici"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={invalid ?? accept.error?.message}
            maxLength={16}
            enterKeyHint="go"
          />
          <BottomActions>
            <Button type="submit" disabled={accept.isPending}>
              Entra nel gruppo
            </Button>
          </BottomActions>
        </PageForm>
      ) : (
        <BottomActions>
          {invite.alreadyMember ? (
            <ButtonLink to={`/gruppi/${invite.groupId}`}>Ci sei già: apri il gruppo</ButtonLink>
          ) : (
            <p>Il gruppo è al completo: {MAX_GROUP_MEMBERS} persone.</p>
          )}
        </BottomActions>
      )}
    </Page>
  )
}
