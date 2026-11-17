// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { DeleteGroupDialog } from '@/pages/admin/groups/DeleteGroupDialog'
import { GroupGrantsSection } from '@/pages/admin/groups/GroupGrantsSection'
import { GroupMembersSection } from '@/pages/admin/groups/GroupMembersSection'
import { GroupNameDialog } from '@/pages/admin/groups/GroupNameDialog'
import classes from '@/pages/admin/groups/Groups.module.css'
import type { GroupBodyProps } from '@/pages/admin/groups/groups.types'

/** Contenu du panneau d'un groupe : membres, accords portés, puis renommage et suppression. */
export const GroupBody = ({ detail, onDeleted }: GroupBodyProps): ReactElement => {
  const { t } = useTranslation('admin')
  const [renaming, setRenaming] = useState<boolean>(false)
  const [deleting, setDeleting] = useState<boolean>(false)

  return (
    <>
      <GroupMembersSection
        groupId={detail.group.id}
        members={detail.members}
      />
      <GroupGrantsSection grants={detail.grants} />
      <section className={classes['danger']}>
        <SectionTitle level={3}>{t('groupPanel.manage')}</SectionTitle>
        <Box className={classes['actions']}>
          <DefaultButton onClick={(): void => setRenaming(true)}>
            {t('groupPanel.rename')}
          </DefaultButton>
          <DangerButton onClick={(): void => setDeleting(true)}>
            {t('groupPanel.delete')}
          </DangerButton>
        </Box>
      </section>
      <GroupNameDialog
        opened={renaming}
        group={detail.group}
        onClose={(): void => setRenaming(false)}
      />
      <DeleteGroupDialog
        group={detail.group}
        opened={deleting}
        onClose={(): void => setDeleting(false)}
        onDeleted={onDeleted}
      />
    </>
  )
}
