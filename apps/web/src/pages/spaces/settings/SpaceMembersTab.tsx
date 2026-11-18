// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useOutletContext } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { useSpaceMemberMutations } from '@/hooks/spaces/useSpaceMutations'
import { useSpaceMembersQuery, useSpaceRolesQuery } from '@/hooks/spaces/useSpaceQueries'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { MemberError } from '@/pages/projects/members/MemberError'
import { MembersTable } from '@/pages/projects/members/MembersTable'
import projectClasses from '@/pages/projects/shared/Projects.module.css'
import { AddSpaceMemberDialog } from '@/pages/spaces/settings/AddSpaceMemberDialog'
import { RemoveSpaceMemberDialog } from '@/pages/spaces/settings/RemoveSpaceMemberDialog'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import type { SpaceContext } from '@/pages/spaces/shared/spaces.shared.types'
import type { ProjectMember } from '@/types/projects/projects.types'

/** Membres d'un espace autonome : comptes et groupes avec leur rôle ; ajout, changement et retrait pour qui gère les membres. */
export const SpaceMembersTab = (): ReactElement => {
  const { t } = useTranslation('spaces')
  const { t: tProjects } = useTranslation('projects')
  const { space } = useOutletContext<SpaceContext>()
  const canManage: boolean =
    space.permissions.includes('space.members.manage') && space.archivedAt === null
  const members = useSpaceMembersQuery(space.id)
  const roles = useSpaceRolesQuery(space.id, canManage)
  const { change } = useSpaceMemberMutations(space.id)
  const [adding, setAdding] = useState<boolean>(false)
  const [removing, setRemoving] = useState<ProjectMember | null>(null)

  let content: ReactElement
  if (members.isError) {
    content = (
      <SpaceFailure
        error={members.error}
        onRetry={(): void => void members.refetch()}
      />
    )
  } else if (members.data === undefined) {
    content = <TableSkeleton />
  } else {
    content = (
      <>
        {change.isError && (
          <Box className={projectClasses['alertGap']}>
            <MemberError error={change.error} />
          </Box>
        )}
        <MembersTable
          members={members.data}
          roles={roles.data ?? []}
          canManage={canManage}
          changingId={change.isPending ? change.variables.bindingId : null}
          onChangeRole={(member: ProjectMember, roleId: string): void => {
            if (roleId !== member.role.id) {
              change.mutate({ bindingId: member.id, role: roleId })
            }
          }}
          onRemove={setRemoving}
        />
        <p className={projectClasses['foot']}>{t('settings.members.hint')}</p>
      </>
    )
  }

  return (
    <>
      <Box className={projectClasses['membersHead']}>
        <Box>
          <SectionTitle level={2}>{tProjects('members.title')}</SectionTitle>
          <p className={projectClasses['membersSub']}>{t('settings.members.subtitle')}</p>
        </Box>
        {canManage && (
          <PrimaryButton
            leftSection={<Icon name="plus" />}
            onClick={(): void => setAdding(true)}
          >
            {tProjects('members.add')}
          </PrimaryButton>
        )}
      </Box>
      {content}
      {canManage && (
        <>
          <AddSpaceMemberDialog
            spaceId={space.id}
            roles={roles.data ?? null}
            rolesFailed={roles.isError}
            opened={adding}
            onClose={(): void => setAdding(false)}
          />
          <RemoveSpaceMemberDialog
            spaceId={space.id}
            member={removing}
            onClose={(): void => setRemoving(null)}
          />
        </>
      )}
    </>
  )
}
