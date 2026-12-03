// -- Imports bibliothèques --
import { useCallback, useMemo, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { DndContext, DragOverlay } from '@dnd-kit/core'
import { Box } from '@mantine/core'
import { useQueryClient } from '@tanstack/react-query'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useFieldsQuery, useWorkflowQuery } from '@/hooks/issues/useProjectDefinitions'
import { useProjectPeople } from '@/hooks/issues/useProjectPeople'
import { invalidatePlanning } from '@/hooks/planning/invalidate'
import { useBacklogQuery, useSprintsQuery } from '@/hooks/planning/usePlanningQueries'
import { useSprintMutations } from '@/hooks/planning/useSprintMutations'
import { useRowSelection } from '@/hooks/useRowSelection'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import { BacklogGroupView } from '@/pages/projects/backlog/BacklogGroupView'
import { RowBody } from '@/pages/projects/backlog/RowBody'
import { SprintsBar } from '@/pages/projects/backlog/SprintsBar'
import type {
  BacklogAccess,
  MoveTarget,
  SprintAction,
} from '@/pages/projects/backlog/backlog.types'
import { moveTargets } from '@/pages/projects/backlog/backlog.utils'
import { SprintDialogs } from '@/pages/projects/backlog/sprints/SprintDialogs'
import { SprintReportPanel } from '@/pages/projects/backlog/sprints/SprintReportPanel'
import { useBacklogActions } from '@/pages/projects/backlog/useBacklogActions'
import { useBacklogDnd } from '@/pages/projects/backlog/useBacklogDnd'
import { useSprintDialogs } from '@/pages/projects/backlog/useSprintDialogs'
import { dropCollision } from '@/pages/projects/planning/dropCollision'
import { ProjectNotFound } from '@/pages/projects/project/ProjectNotFound'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { BulkBar } from '@/pages/projects/tickets/bulk/BulkBar'
import { CreateTicketDialog } from '@/pages/projects/tickets/create/CreateTicketDialog'
import { statusOf } from '@/services/api/error.utils'
import { groupKey } from '@/services/planning/backlog.service'
import type { Backlog, BacklogDepth, BacklogGroup } from '@/types/planning/backlog.types'
import type { PlanningIssue } from '@/types/planning/planning.types'
import type { Sprint } from '@/types/planning/sprints.types'

const NO_GROUPS: readonly BacklogGroup[] = []

/**
 * Onglet du backlog : les tickets non terminés classés, par sprint quand les sprints sont activés. Se classe au
 * glisser ou par les boutons d'une ligne, se planifie en déposant dans un sprint ; la gestion des sprints est
 * ici aussi. Le serveur décide de chaque geste ; un refus remet la ligne et le dit.
 */
export const ProjectBacklogTab = (): ReactElement => {
  const { t } = useTranslation('planning')
  const { project } = useProjectContext()
  const client = useQueryClient()
  const [depth, setDepth] = useState<BacklogDepth>({})
  const [creating, setCreating] = useState<boolean>(false)
  const [report, setReport] = useState<Sprint | null>(null)
  const query = useBacklogQuery(project.id, depth)
  const sprintList = useSprintsQuery(project.id)
  const workflow = useWorkflowQuery(project.id)
  const fields = useFieldsQuery(project.id)
  const { people } = useProjectPeople(project.id)
  const sprintMutations = useSprintMutations(project.id)
  const dialogs = useSprintDialogs()
  const backlog: Backlog | undefined = query.data
  const groups: readonly BacklogGroup[] = backlog?.groups ?? NO_GROUPS
  const sprintsEnabled: boolean = backlog?.sprintsEnabled ?? false
  const rows: PlanningIssue[] = groups.flatMap(
    (group: BacklogGroup): PlanningIssue[] => group.issues,
  )
  const selection = useRowSelection(rows.map((issue: PlanningIssue): string => issue.id))
  const results: number = groups.reduce(
    (sum: number, group: BacklogGroup): number => sum + group.total,
    0,
  )
  const access: BacklogAccess = {
    canRank: project.permissions.includes('issue.edit.any'),
    canPlan: project.permissions.includes('sprint.manage'),
  }
  const canCreate: boolean =
    project.permissions.includes('issue.create') && project.archivedAt === null
  const actions = useBacklogActions(project.id, groups, access.canRank)
  const dnd = useBacklogDnd({
    groups,
    access,
    onRank: actions.rankTo,
    onPlan: actions.planTo,
  })
  const targets: Map<string, MoveTarget[]> = useMemo(
    (): Map<string, MoveTarget[]> =>
      new Map(
        groups.map((group: BacklogGroup): [string, MoveTarget[]] => [
          groupKey(group),
          moveTargets(groups, groupKey(group), t('backlog.group.backlog')),
        ]),
      ),
    [groups, t],
  )
  const planned: BacklogGroup[] = groups.filter(
    (group: BacklogGroup): boolean => group.sprint?.state === 'planned',
  )
  const onMore = useCallback(
    (key: string): void =>
      setDepth((state: BacklogDepth): BacklogDepth => ({
        ...state,
        [key]: (state[key] ?? 0) + 1,
      })),
    [],
  )
  const onSprint = (action: SprintAction, sprint: Sprint): void => {
    if (action === 'up' || action === 'down') {
      const ids: string[] = planned.map((group: BacklogGroup): string => group.id ?? '')
      const at: number = ids.indexOf(sprint.id)
      const to: number = action === 'up' ? at - 1 : at + 1
      if (at < 0 || to < 0 || to >= ids.length) {
        return
      }
      const next: string[] = [...ids]
      next.splice(to, 0, ...next.splice(at, 1))
      sprintMutations.reorder.mutate(next)

      return
    }
    dialogs.open({ kind: action, sprint })
  }

  if (query.isError && statusOf(query.error) === 404) {
    return <ProjectNotFound />
  }
  if (query.isError && backlog === undefined) {
    return (
      <ProjectFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  }
  if (backlog === undefined) {
    return <LoadingState variant="page" />
  }
  const readOnly: boolean = !access.canRank && !(sprintsEnabled && access.canPlan)

  return (
    <Box className={classes['backlog']}>
      <Box className={classes['toolbar']}>
        {canCreate ? (
          <PrimaryButton
            leftSection={<Icon name="plus" />}
            onClick={(): void => setCreating(true)}
          >
            {t('backlog.create')}
          </PrimaryButton>
        ) : (
          <span />
        )}
      </Box>
      <SprintsBar
        enabled={sprintsEnabled}
        canManage={access.canPlan}
        closed={(sprintList.data?.sprints ?? []).filter(
          (sprint: Sprint): boolean => sprint.state === 'closed',
        )}
        onCreate={(): void => dialogs.open({ kind: 'create' })}
        onToggle={(enable: boolean): void => dialogs.open({ kind: 'toggle', enable })}
        onReport={setReport}
      />
      {readOnly && <InlineAlert tone="info">{t('backlog.readOnly')}</InlineAlert>}
      <BulkBar
        project={project}
        scope={{ workflow: workflow.data ?? null, people }}
        state={{
          selection,
          issues: rows,
          filters: { backlog: 'all' },
          hasMore: results > rows.length,
          total: results,
        }}
        onDone={(): void => void invalidatePlanning(client, project.id)}
      />
      {actions.notice !== null && (
        <Box className={classes['notice']}>
          <Box className={classes['noticeText']}>
            <InlineAlert tone="danger">{actions.notice}</InlineAlert>
          </Box>
          <DefaultButton
            size="sm"
            onClick={actions.dismiss}
          >
            {t('backlog.refused.dismiss')}
          </DefaultButton>
        </Box>
      )}
      {sprintMutations.reorder.isError && (
        <InlineAlert tone="danger">{t('backlog.refused.reorder')}</InlineAlert>
      )}
      <DndContext
        sensors={dnd.sensors}
        collisionDetection={dropCollision}
        accessibility={{
          announcements: dnd.announcements,
          screenReaderInstructions: { draggable: dnd.instructions },
        }}
        {...dnd.handlers}
      >
        {groups.map((group: BacklogGroup): ReactElement => {
          const at: number = planned.indexOf(group)

          return (
            <BacklogGroupView
              key={groupKey(group)}
              group={group}
              projectId={project.id}
              access={access}
              sprintsEnabled={sprintsEnabled}
              targets={targets.get(groupKey(group)) ?? []}
              pendingId={actions.pendingId}
              drag={dnd.drag}
              plannedFirst={at === 0}
              plannedLast={at === planned.length - 1}
              onRank={actions.rank}
              onMoveTo={actions.moveTo}
              onMore={onMore}
              onSprint={onSprint}
              selection={selection}
            />
          )
        })}
        <DragOverlay dropAnimation={null}>
          {dnd.held === null ? null : (
            <Box className={`${classes['row']} ${classes['rowOverlay']}`}>
              <RowBody
                issue={dnd.held as PlanningIssue}
                projectId={project.id}
                pending={false}
              />
            </Box>
          )}
        </DragOverlay>
      </DndContext>
      <SprintDialogs
        projectId={project.id}
        state={dialogs}
        groups={groups}
      />
      <SprintReportPanel
        projectId={project.id}
        sprint={report}
        onClose={(): void => setReport(null)}
      />
      {canCreate && workflow.data !== undefined && (
        <CreateTicketDialog
          project={project}
          opened={creating}
          workflow={workflow.data}
          fields={fields.data ?? null}
          people={people}
          onClose={(): void => {
            setCreating(false)
            void invalidatePlanning(client, project.id)
          }}
        />
      )}
    </Box>
  )
}
