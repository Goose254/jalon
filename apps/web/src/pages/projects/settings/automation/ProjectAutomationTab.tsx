// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'
import { AUTOMATION_RULES_MAX } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { useAutomationMutations } from '@/hooks/automation/useAutomationMutations'
import { useAutomationRulesQuery } from '@/hooks/automation/useAutomationQueries'
import { useProjectPeople } from '@/hooks/issues/useProjectPeople'
import { useWorkflowQuery } from '@/hooks/workflow/useWorkflowQuery'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { DeleteRuleDialog } from '@/pages/projects/settings/automation/DeleteRuleDialog'
import { RuleDialog } from '@/pages/projects/settings/automation/RuleDialog'
import { RuleExamples } from '@/pages/projects/settings/automation/RuleExamples'
import { RulesTable } from '@/pages/projects/settings/automation/RulesTable'
import { RunsDialog } from '@/pages/projects/settings/automation/RunsDialog'
import type {
  RuleDraft,
  RuleTarget,
  SentenceContext,
} from '@/pages/projects/settings/automation/automation.types'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { SettingsSection } from '@/pages/projects/settings/shared/SettingsSection'
import { neighbourOf, swapIds } from '@/pages/projects/settings/shared/order.utils'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { projectHomePath } from '@/router/constants'
import type { AutomationRule } from '@/types/automation/automation.types'

/**
 * Règles d'automatisation du projet : liste ordonnée avec sa phrase, son interrupteur et sa dernière exécution,
 * exemples quand il n'y en a aucune. Sans le droit de les gérer, retour à l'aperçu.
 */
export const ProjectAutomationTab = (): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { project } = useProjectContext()
  const canManage: boolean = project.permissions.includes('project.automation.manage')
  const rules = useAutomationRulesQuery(project.id, canManage)
  const workflow = useWorkflowQuery(project.id)
  const people = useProjectPeople(project.id)
  const { order, setEnabled } = useAutomationMutations(project.id)
  const form = useDialogTarget<RuleTarget>()
  const removal = useDialogTarget<AutomationRule>()
  const runs = useDialogTarget<AutomationRule>()

  if (!canManage) {
    return (
      <Navigate
        to={projectHomePath(project.id)}
        replace
      />
    )
  }
  const loadError: Error | null = rules.error ?? workflow.error
  if (loadError !== null) {
    return (
      <ProjectFailure
        error={loadError}
        onRetry={(): void => {
          void rules.refetch()
          void workflow.refetch()
        }}
      />
    )
  }
  if (rules.data === undefined || workflow.data === undefined) {
    return <TableSkeleton />
  }

  const all: AutomationRule[] = rules.data
  const full: boolean = all.length >= AUTOMATION_RULES_MAX
  const failure: Error | null = order.error ?? setEnabled.error
  const context: SentenceContext = {
    statuses: workflow.data.statuses,
    types: workflow.data.types,
    people: people.people,
  }

  const move = (rule: AutomationRule, delta: -1 | 1): void => {
    const neighbour: AutomationRule | undefined = neighbourOf(all, rule.id, delta)
    if (neighbour !== undefined && !order.isPending) {
      order.mutate(
        swapIds(
          all.map((candidate: AutomationRule): string => candidate.id),
          rule.id,
          neighbour.id,
        ),
      )
    }
  }

  return (
    <Box className={classes['stack']}>
      {failure !== null && <DefinitionError error={failure} />}
      <SettingsSection
        title={t('automation.title')}
        description={t('automation.description')}
        addLabel={full ? undefined : t('automation.add')}
        onAdd={(): void => form.open()}
      >
        <Box className={classes['padded']}>
          <p className={classes['note']}>{t('automation.gitlabNote')}</p>
        </Box>
        {full && (
          <Box className={classes['padded']}>
            <InlineAlert tone="info">
              {t('automation.full', { count: AUTOMATION_RULES_MAX })}
            </InlineAlert>
          </Box>
        )}
        {all.length === 0 ? (
          <RuleExamples
            statuses={workflow.data.statuses}
            onPick={(draft: RuleDraft): void => form.open({ kind: 'example', draft })}
          />
        ) : (
          <RulesTable
            rules={all}
            context={context}
            busy={setEnabled.isPending}
            onMove={move}
            onToggle={(rule: AutomationRule): void =>
              setEnabled.mutate({ id: rule.id, enabled: !rule.enabled })
            }
            onEdit={(rule: AutomationRule): void => form.open({ kind: 'edit', rule })}
            onDuplicate={(rule: AutomationRule): void => form.open({ kind: 'duplicate', rule })}
            onRuns={(rule: AutomationRule): void => runs.open(rule)}
            onDelete={(rule: AutomationRule): void => removal.open(rule)}
          />
        )}
      </SettingsSection>
      <RuleDialog
        projectId={project.id}
        target={form.item}
        context={context}
        opened={form.opened}
        onClose={form.close}
      />
      <DeleteRuleDialog
        projectId={project.id}
        rule={removal.item}
        opened={removal.opened}
        onClose={removal.close}
      />
      <RunsDialog
        projectId={project.id}
        rule={runs.item}
        opened={runs.opened}
        onClose={runs.close}
      />
    </Box>
  )
}
