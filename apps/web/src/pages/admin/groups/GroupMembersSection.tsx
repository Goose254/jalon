// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { useGroupMutations } from '@/hooks/admin/useGroups'
import { GroupMembersTable } from '@/pages/admin/groups/GroupMembersTable'
import classes from '@/pages/admin/groups/Groups.module.css'
import { MemberAdder } from '@/pages/admin/groups/MemberAdder'
import type { GroupMembersSectionProps } from '@/pages/admin/groups/groups.types'
import { AccessError } from '@/pages/admin/shared/AccessError'
import type { GroupMember } from '@/types/admin/authz.types'

/** Membres d'un groupe : ajout par le sélecteur de personnes et retrait ligne à ligne, chacun attendant le serveur. */
export const GroupMembersSection = ({
  groupId,
  members,
}: GroupMembersSectionProps): ReactElement => {
  const { t } = useTranslation('admin')
  const { addMember, removeMember } = useGroupMutations()

  return (
    <section className={classes['section']}>
      <h3 className={classes['sectionTitle']}>
        {t('groupPanel.members.title', { count: members.length })}
      </h3>
      <MemberAdder
        groupId={groupId}
        addMember={addMember}
      />
      {removeMember.error && <AccessError error={removeMember.error} />}
      <GroupMembersTable
        members={members}
        busy={removeMember.isPending}
        onRemove={(member: GroupMember): void => {
          addMember.reset()
          removeMember.mutate({ groupId, userId: member.id })
        }}
      />
    </section>
  )
}
