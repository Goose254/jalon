// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import { BacklogRow } from '@/pages/projects/backlog/BacklogRow'
import { GroupHeader } from '@/pages/projects/backlog/GroupHeader'
import type { BacklogGroupViewProps } from '@/pages/projects/backlog/backlog.types'
import { groupDropId } from '@/pages/projects/backlog/backlog.utils'
import { groupKey } from '@/services/planning/backlog.service'
import type { PlanningIssue } from '@/types/planning/planning.types'

/**
 * Un groupe du backlog : son en-tête, ses lignes classées et « Charger plus ». Zone de dépôt : pendant un glisser,
 * un groupe qui ne peut pas recevoir la ligne tenue est estompé.
 */
export const BacklogGroupView = ({
  group,
  projectId,
  access,
  sprintsEnabled,
  targets,
  pendingId,
  drag,
  plannedFirst,
  plannedLast,
  onRank,
  onMoveTo,
  onMore,
  onSprint,
  selection,
}: BacklogGroupViewProps): ReactElement => {
  const { t } = useTranslation('planning')
  const key: string = groupKey(group)
  const dragging: boolean = drag.activeId !== null
  const origin: boolean = key === drag.fromGroup
  const blocked: boolean = dragging && (origin ? !access.canRank : !access.canPlan)
  const { setNodeRef } = useDroppable({
    id: groupDropId(key),
    data: { type: 'group', key },
    disabled: blocked,
  })
  const draggable: boolean = access.canRank || (sprintsEnabled && access.canPlan)
  const rowTargets = access.canPlan && sprintsEnabled ? targets : []
  const ids: string[] = group.issues.map((issue: PlanningIssue): string => issue.id)
  const more: boolean = group.nextCursor !== null

  return (
    <Box
      ref={setNodeRef}
      component="section"
      aria-label={group.sprint?.name ?? t('backlog.group.backlog')}
      className={classes['group']}
      data-droppable={dragging && !blocked}
      data-over={dragging && !blocked && drag.overGroup === key}
      data-blocked={blocked}
    >
      <GroupHeader
        group={group}
        canManage={access.canPlan && sprintsEnabled}
        plannedFirst={plannedFirst}
        plannedLast={plannedLast}
        onSprint={onSprint}
      />
      <SortableContext
        items={ids}
        strategy={verticalListSortingStrategy}
      >
        <ul className={classes['list']}>
          {group.issues.map((issue: PlanningIssue, index: number): ReactElement => (
            <BacklogRow
              key={issue.id}
              issue={issue}
              projectId={projectId}
              first={index === 0}
              last={index === group.issues.length - 1}
              more={more}
              canRank={access.canRank}
              draggable={draggable}
              targets={rowTargets}
              pending={pendingId === issue.id}
              blocked={blocked}
              drop={dragging && !origin && drag.overRow === issue.id ? drag.overSide : null}
              selected={selection.selected.has(issue.id)}
              onSelect={selection.toggle}
              onRank={onRank}
              onMoveTo={onMoveTo}
            />
          ))}
        </ul>
      </SortableContext>
      {group.issues.length === 0 && (
        <p className={classes['empty']}>
          {group.sprint === null ? t('backlog.group.emptyBacklog') : t('backlog.group.emptySprint')}
        </p>
      )}
      {more && (
        <Box className={classes['more']}>
          <DefaultButton
            size="sm"
            onClick={(): void => onMore(key)}
          >
            {t('backlog.group.more')}
          </DefaultButton>
          <span className={classes['hint']}>
            {t('backlog.group.shown', { shown: group.issues.length, total: group.total })}
          </span>
        </Box>
      )}
    </Box>
  )
}
