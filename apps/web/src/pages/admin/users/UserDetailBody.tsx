// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'

// -- Imports internes --
import type { UserMutations } from '@/hooks/admin/types'
import { useUserMutations } from '@/hooks/admin/useUserMutations'
import { ActionError } from '@/pages/admin/users/ActionError'
import { UserAccountSection } from '@/pages/admin/users/UserAccountSection'
import { UserActionsSection } from '@/pages/admin/users/UserActionsSection'
import { UserSessionsSection } from '@/pages/admin/users/UserSessionsSection'
import type { UserDetailBodyProps } from '@/pages/admin/users/users.types'

/** Contenu du panneau : faits du compte, sessions, actions, et le message de la dernière action refusée. */
export const UserDetailBody = ({ detail, currentUserId }: UserDetailBodyProps): ReactElement => {
  const mutations: UserMutations = useUserMutations(detail.user.id)
  const [error, setError] = useState<Error | null>(null)

  return (
    <>
      {error && <ActionError error={error} />}
      <UserAccountSection
        user={detail.user}
        factors={detail.factors}
      />
      <UserSessionsSection
        sessions={detail.sessions}
        mutations={mutations}
        onError={setError}
      />
      <UserActionsSection
        user={detail.user}
        sessionCount={detail.sessions.length}
        isSelf={detail.user.id === currentUserId}
        mutations={mutations}
        onError={setError}
      />
    </>
  )
}
