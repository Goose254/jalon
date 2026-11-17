// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { CompleteSprintDialog } from '@/pages/projects/backlog/sprints/CompleteSprintDialog'
import { DeleteSprintDialog } from '@/pages/projects/backlog/sprints/DeleteSprintDialog'
import { SprintFormDialog } from '@/pages/projects/backlog/sprints/SprintFormDialog'
import { StartSprintDialog } from '@/pages/projects/backlog/sprints/StartSprintDialog'
import { ToggleSprintsDialog } from '@/pages/projects/backlog/sprints/ToggleSprintsDialog'
import type { SprintDialogsProps } from '@/pages/projects/backlog/sprints/sprints.types'
import type { BacklogGroup } from '@/types/planning/backlog.types'
import type { Sprint } from '@/types/planning/sprints.types'

/** Les fenêtres de sprint : celle qui correspond à l'état s'ouvre, les autres restent fermées. */
export const SprintDialogs = ({ projectId, state, groups }: SprintDialogsProps): ReactElement => {
  const { current, opened, close } = state
  const sprints: Sprint[] = groups.flatMap((group: BacklogGroup): Sprint[] =>
    group.sprint === null ? [] : [group.sprint],
  )
  const active: Sprint | null =
    sprints.find((sprint: Sprint): boolean => sprint.state === 'active') ?? null
  const planned: Sprint[] = sprints.filter((sprint: Sprint): boolean => sprint.state === 'planned')
  const common = { projectId, onClose: close }

  return (
    <>
      <SprintFormDialog
        key={current?.kind === 'edit' ? current.sprint.id : 'new'}
        {...common}
        sprint={current?.kind === 'edit' ? current.sprint : null}
        opened={opened && (current?.kind === 'create' || current?.kind === 'edit')}
      />
      {current?.kind === 'start' && (
        <StartSprintDialog
          key={current.sprint.id}
          {...common}
          sprint={current.sprint}
          active={active}
          opened={opened}
        />
      )}
      {current?.kind === 'complete' && (
        <CompleteSprintDialog
          key={current.sprint.id}
          {...common}
          sprint={current.sprint}
          planned={planned.filter((sprint: Sprint): boolean => sprint.id !== current.sprint.id)}
          opened={opened}
        />
      )}
      {current?.kind === 'delete' && (
        <DeleteSprintDialog
          key={current.sprint.id}
          {...common}
          sprint={current.sprint}
          opened={opened}
        />
      )}
      {current?.kind === 'toggle' && (
        <ToggleSprintsDialog
          {...common}
          enable={current.enable}
          blockers={{
            active: active !== null,
            planned: planned.filter((sprint: Sprint): boolean => sprint.totals.issues > 0).length,
          }}
          opened={opened}
        />
      )}
    </>
  )
}
