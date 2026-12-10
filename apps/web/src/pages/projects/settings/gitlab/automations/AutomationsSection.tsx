// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { Card } from '@/components/ui/molecules/cards/Card'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { useAutomationMutations, useAutomationsQuery } from '@/hooks/gitlab/useAutomations'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { GitlabError } from '@/pages/gitlab/shared/GitlabError'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import { AutomationDialog } from '@/pages/projects/settings/gitlab/automations/AutomationDialog'
import { AutomationsTable } from '@/pages/projects/settings/gitlab/automations/AutomationsTable'
import { DeleteAutomationDialog } from '@/pages/projects/settings/gitlab/automations/DeleteAutomationDialog'
import type { GitlabSectionProps } from '@/pages/projects/settings/gitlab/gitlab.types'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import type { AutomationLink, GitlabAutomation } from '@/types/gitlab/gitlab.types'

/** Règles d'automatisation : lisibles par tout membre, écrites par qui gère le workflow. */
export const AutomationsSection = ({ project }: GitlabSectionProps): ReactElement => {
  const { t } = useTranslation('gitlab')
  const canManage: boolean = project.permissions.includes('project.workflow.manage')
  const query = useAutomationsQuery(project.id)
  const { update } = useAutomationMutations(project.id)
  const form = useDialogTarget<GitlabAutomation>()
  const removal = useDialogTarget<GitlabAutomation>()
  const links = query.data?.links ?? []
  const manualOnly: boolean =
    links.length > 0 && links.every((link: AutomationLink): boolean => !link.webhook)

  let content: ReactElement
  if (query.isError) {
    content = (
      <Box className={classes['padded']}>
        <GitlabError error={query.error} />
      </Box>
    )
  } else if (query.data === undefined) {
    content = <TableSkeleton rows={2} />
  } else if (query.data.automations.length === 0) {
    content = (
      <EmptyState
        title={t('automations.empty.title')}
        description={
          links.length === 0 ? t('automations.empty.noLink') : t('automations.empty.text')
        }
      />
    )
  } else {
    content = (
      <AutomationsTable
        automations={query.data.automations}
        canManage={canManage}
        busy={update.isPending}
        onToggle={(automation: GitlabAutomation): void =>
          update.mutate({ id: automation.id, change: { enabled: !automation.enabled } })
        }
        onEdit={(automation: GitlabAutomation): void => form.open(automation)}
        onDelete={(automation: GitlabAutomation): void => removal.open(automation)}
      />
    )
  }

  return (
    <Card
      title={t('automations.title')}
      description={t('automations.description')}
      action={
        canManage && links.length > 0 ? (
          <PrimaryButton
            size="sm"
            leftSection={<Icon name="plus" />}
            onClick={(): void => form.open()}
          >
            {t('automations.add')}
          </PrimaryButton>
        ) : undefined
      }
    >
      <Box className={classes['padded']}>
        <InlineAlert tone="info">{t('automations.workflowNote')}</InlineAlert>
        <InlineAlert tone="neutral">{t('automations.rulesNote')}</InlineAlert>
        {manualOnly && <InlineAlert tone="neutral">{t('automations.manualNote')}</InlineAlert>}
        {!canManage && <InlineAlert tone="neutral">{t('automations.readOnly')}</InlineAlert>}
        {update.isError && <GitlabError error={update.error} />}
      </Box>
      {content}
      {canManage && (
        <>
          <AutomationDialog
            key={form.item?.id ?? 'new'}
            projectId={project.id}
            automation={form.item}
            links={links}
            opened={form.opened}
            onClose={form.close}
          />
          <DeleteAutomationDialog
            key={removal.item?.id ?? 'none'}
            projectId={project.id}
            automation={removal.item}
            opened={removal.opened}
            onClose={removal.close}
          />
        </>
      )}
    </Card>
  )
}
