// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'

// -- Imports internes --
import type { UserMutations } from '@/hooks/admin/types'
import { useUserMutations } from '@/hooks/admin/useUserMutations'
import { usePermissions } from '@/hooks/usePermissions'
import { ActionError } from '@/pages/admin/users/ActionError'
import { UserAccountSection } from '@/pages/admin/users/UserAccountSection'
import { UserActionsSection } from '@/pages/admin/users/UserActionsSection'
import { UserAssistantsSection } from '@/pages/admin/users/UserAssistantsSection'
import { UserIdentitySection } from '@/pages/admin/users/UserIdentitySection'
import { UserSessionsSection } from '@/pages/admin/users/UserSessionsSection'
import type { UserDetailBodyProps } from '@/pages/admin/users/users.types'

/** Contenu du panneau : faits du compte, sessions, assistants connectés, actions, et le message de la dernière action refusée. */
export const UserDetailBody = ({ detail, currentUserId }: UserDetailBodyProps): ReactElement => {
  const mutations: UserMutations = useUserMutations(detail.user.id)
  const { holdsEveryInstanceKey } = usePermissions()
  const [error, setError] = useState<Error | null>(null)

  return (
    <>
      {error && <ActionError error={error} />}
      <UserIdentitySection
        // Les champs repartent du compte enregistré quand le détail change.
        key={`${detail.user.firstName}|${detail.user.lastName}|${detail.user.jobTitle ?? ''}|${detail.user.email}`}
        user={detail.user}
        locked={detail.user.isInstanceAdmin && !holdsEveryInstanceKey}
        mutations={mutations}
        onError={setError}
      />
      <UserAccountSection
        user={detail.user}
        factors={detail.factors}
      />
      <UserSessionsSection
        sessions={detail.sessions}
        locked={detail.user.isInstanceAdmin && !holdsEveryInstanceKey}
        mutations={mutations}
        onError={setError}
      />
      <UserAssistantsSection
        userId={detail.user.id}
        locked={detail.user.isInstanceAdmin && !holdsEveryInstanceKey}
      />
      <UserActionsSection
        user={detail.user}
        sessionCount={detail.sessions.length}
        isSelf={detail.user.id === currentUserId}
        canManageAdmins={holdsEveryInstanceKey}
        mutations={mutations}
        onError={setError}
      />
    </>
  )
}
