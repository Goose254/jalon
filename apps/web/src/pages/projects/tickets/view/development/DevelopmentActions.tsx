// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { CreateBranchDialog } from '@/pages/projects/tickets/view/development/CreateBranchDialog'
import { CreateMergeRequestDialog } from '@/pages/projects/tickets/view/development/CreateMergeRequestDialog'
import classes from '@/pages/projects/tickets/view/development/Development.module.css'
import type {
  DevelopmentActionsProps,
  DevelopmentDialogKind,
} from '@/pages/projects/tickets/view/development/development.types'
import type { DevelopmentLink } from '@/types/gitlab/gitlab.types'

/** Actions sur GitLab pour qui peut modifier le ticket et dispose d'un dépôt actif ; sinon rien n'est affiché. */
export const DevelopmentActions = ({
  context,
  development,
}: DevelopmentActionsProps): ReactElement | null => {
  const { t } = useTranslation('gitlab')
  const [open, setOpen] = useState<DevelopmentDialogKind>(null)
  const links: DevelopmentLink[] = development.links.filter(
    (link: DevelopmentLink): boolean => link.enabled,
  )

  if (!context.access.edit || links.length === 0) {
    return null
  }

  return (
    <Box className={classes['actions']}>
      <SecondaryButton
        size="sm"
        leftSection={<Icon name="plus" />}
        onClick={(): void => setOpen('branch')}
      >
        {t('development.actions.branch')}
      </SecondaryButton>
      <SecondaryButton
        size="sm"
        leftSection={<Icon name="plus" />}
        onClick={(): void => setOpen('mergeRequest')}
      >
        {t('development.actions.mergeRequest')}
      </SecondaryButton>
      {open === 'branch' && (
        <CreateBranchDialog
          context={context}
          links={links}
          branches={development.branches}
          onClose={(): void => setOpen(null)}
        />
      )}
      {open === 'mergeRequest' && (
        <CreateMergeRequestDialog
          context={context}
          links={links}
          branches={development.branches}
          onClose={(): void => setOpen(null)}
        />
      )}
    </Box>
  )
}
