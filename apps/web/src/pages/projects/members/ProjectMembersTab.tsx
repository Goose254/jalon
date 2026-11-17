// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { useMemberMutations } from '@/hooks/projects/useProjectMutations'
import { useGrantableRolesQuery, useMembersQuery } from '@/hooks/projects/useProjectQueries'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { AddMemberDialog } from '@/pages/projects/members/AddMemberDialog'
import { MemberError } from '@/pages/projects/members/MemberError'
import { MembersTable } from '@/pages/projects/members/MembersTable'
import { RemoveMemberDialog } from '@/pages/projects/members/RemoveMemberDialog'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import classes from '@/pages/projects/shared/Projects.module.css'
import type { ProjectMember } from '@/types/projects/projects.types'

/** Membres : comptes et groupes avec leur rôle ; ajout, changement de rôle et retrait pour qui gère les membres. */
export const ProjectMembersTab = (): ReactElement => {
  const { t } = useTranslation('projects')
  const { project } = useProjectContext()
  const canManage: boolean = project.permissions.includes('project.members.manage')
  const members = useMembersQuery(project.id)
  const roles = useGrantableRolesQuery(project.id, canManage)
  const { change } = useMemberMutations(project.id)
  const [adding, setAdding] = useState<boolean>(false)
  const [removing, setRemoving] = useState<ProjectMember | null>(null)

  let content: ReactElement
  if (members.isError) {
    content = (
      <ProjectFailure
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
          <Box className={classes['alertGap']}>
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
        <p className={classes['foot']}>{t('members.hint')}</p>
      </>
    )
  }

  return (
    <>
      <Box className={classes['membersHead']}>
        <Box>
          <SectionTitle level={2}>{t('members.title')}</SectionTitle>
          <p className={classes['membersSub']}>{t('members.subtitle')}</p>
        </Box>
        {canManage && (
          <PrimaryButton
            leftSection={<Icon name="plus" />}
            onClick={(): void => setAdding(true)}
          >
            {t('members.add')}
          </PrimaryButton>
        )}
      </Box>
      {content}
      {canManage && (
        <>
          <AddMemberDialog
            projectId={project.id}
            roles={roles.data ?? null}
            rolesFailed={roles.isError}
            opened={adding}
            onClose={(): void => setAdding(false)}
          />
          <RemoveMemberDialog
            projectId={project.id}
            member={removing}
            onClose={(): void => setRemoving(null)}
          />
        </>
      )}
    </>
  )
}
