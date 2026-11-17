// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { SettingsSection } from '@/pages/projects/settings/shared/SettingsSection'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import { DeleteTransitionDialog } from '@/pages/projects/settings/workflow/DeleteTransitionDialog'
import { TransitionDialog } from '@/pages/projects/settings/workflow/TransitionDialog'
import { TransitionWarnings } from '@/pages/projects/settings/workflow/TransitionWarnings'
import { TransitionsTable } from '@/pages/projects/settings/workflow/TransitionsTable'
import { useTransitionRoute } from '@/pages/projects/settings/workflow/useTransitionRoute'
import type { TransitionsSectionProps } from '@/pages/projects/settings/workflow/workflow.types'
import { transitionWarnings } from '@/pages/projects/settings/workflow/workflow.utils'
import type { Transition } from '@/types/workflow/workflow.types'

/** Transitions du projet : qui peut aller de quel statut à quel autre, avec ce que ces règles impliquent. */
export const TransitionsSection = ({
  projectId,
  workflow,
  roles,
  rolesFailed,
}: TransitionsSectionProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const form = useDialogTarget<Transition>()
  const removal = useDialogTarget<Transition>()
  const routeOf = useTransitionRoute(workflow.statuses)

  return (
    <SettingsSection
      title={t('workflow.transitions.title')}
      description={t('workflow.transitions.description')}
      addLabel={t('workflow.transitions.add')}
      onAdd={(): void => form.open()}
    >
      <Box className={`${classes['padded']} ${classes['sectionBody']}`}>
        <InlineAlert tone="info">{t('workflow.transitions.rules')}</InlineAlert>
        <TransitionWarnings
          warnings={transitionWarnings(workflow.statuses, workflow.transitions)}
        />
      </Box>
      <TransitionsTable
        transitions={workflow.transitions}
        statuses={workflow.statuses}
        roles={rolesFailed ? null : roles}
        onEdit={(transition: Transition): void => form.open(transition)}
        onDelete={(transition: Transition): void => removal.open(transition)}
      />
      <TransitionDialog
        key={form.item?.id ?? 'new'}
        projectId={projectId}
        transition={form.item}
        statuses={workflow.statuses}
        roles={roles}
        rolesFailed={rolesFailed}
        opened={form.opened}
        onClose={form.close}
      />
      <DeleteTransitionDialog
        projectId={projectId}
        transition={removal.item}
        label={removal.item === null ? '' : routeOf(removal.item)}
        opened={removal.opened}
        onClose={removal.close}
      />
    </SettingsSection>
  )
}
