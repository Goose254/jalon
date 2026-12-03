// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { useStatusMutations, useWipBlockingMutation } from '@/hooks/workflow/useWorkflowMutations'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { SettingsSection } from '@/pages/projects/settings/shared/SettingsSection'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import { DeleteStatusDialog } from '@/pages/projects/settings/workflow/DeleteStatusDialog'
import { StatusDialog } from '@/pages/projects/settings/workflow/StatusDialog'
import { StatusesTable } from '@/pages/projects/settings/workflow/StatusesTable'
import type { WorkflowSectionProps } from '@/pages/projects/settings/workflow/workflow.types'
import { sortedStatuses } from '@/pages/projects/settings/workflow/workflow.utils'
import type { IssueStatus } from '@/types/workflow/workflow.types'

/** Statuts du projet dans l'ordre : ajout, renommage, catégorie, ordre par boutons, suppression. */
export const StatusesSection = ({ projectId, workflow }: WorkflowSectionProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { update } = useStatusMutations(projectId)
  const wipBlocking = useWipBlockingMutation(projectId)
  const form = useDialogTarget<IssueStatus>()
  const removal = useDialogTarget<IssueStatus>()
  const statuses: IssueStatus[] = sortedStatuses(workflow.statuses)
  // Le statut visé par la suppression est relu dans la liste à jour : son nombre de tickets a pu changer.
  const doomed: IssueStatus | null =
    statuses.find((status: IssueStatus): boolean => status.id === removal.item?.id) ?? removal.item

  // Un déplacement à la fois : le suivant part de l'ordre rendu par le serveur.
  const move = (status: IssueStatus, delta: -1 | 1): void => {
    if (!update.isPending) {
      update.mutate({ id: status.id, change: { position: statuses.indexOf(status) + delta } })
    }
  }

  return (
    <SettingsSection
      title={t('workflow.statuses.title')}
      description={t('workflow.statuses.description')}
      addLabel={t('workflow.statuses.add')}
      onAdd={(): void => form.open()}
    >
      {update.isError && (
        <Box className={`${classes['padded']}`}>
          <DefinitionError error={update.error} />
        </Box>
      )}
      <StatusesTable
        statuses={statuses}
        onMove={move}
        onEdit={(status: IssueStatus): void => form.open(status)}
        onDelete={(status: IssueStatus): void => removal.open(status)}
      />
      <Box className={classes['padded']}>
        <SwitchField
          label={t('workflow.statuses.wipBlocking.label')}
          hint={t('workflow.statuses.wipBlocking.hint')}
          checked={workflow.wipLimitsBlocking}
          disabled={wipBlocking.isPending}
          onChange={(checked: boolean): void => wipBlocking.mutate(checked)}
        />
        {wipBlocking.isError && <DefinitionError error={wipBlocking.error} />}
      </Box>
      <StatusDialog
        key={form.item?.id ?? 'new'}
        projectId={projectId}
        status={form.item}
        opened={form.opened}
        onClose={form.close}
      />
      <DeleteStatusDialog
        key={doomed?.id ?? 'none'}
        projectId={projectId}
        status={doomed}
        others={statuses.filter((status: IssueStatus): boolean => status.id !== doomed?.id)}
        opened={removal.opened}
        onClose={removal.close}
      />
    </SettingsSection>
  )
}
