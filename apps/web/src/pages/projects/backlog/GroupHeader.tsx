// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import type { ActionMenuItem } from '@/components/ui/molecules/types/menu.types'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import type { GroupHeaderProps } from '@/pages/projects/backlog/backlog.types'
import { Totals } from '@/pages/projects/planning/Totals'
import type { Sprint } from '@/types/planning/sprints.types'
import { formatLongDate } from '@/utils/date.utils'

const sprintMenu = (
  sprint: Sprint,
  first: boolean,
  last: boolean,
  labels: Record<string, string>,
  onSprint: GroupHeaderProps['onSprint'],
): ActionMenuItem[] => [
  { key: 'edit', label: labels['edit'] ?? '', onSelect: (): void => onSprint('edit', sprint) },
  ...(sprint.state === 'planned'
    ? [
        ...(first
          ? []
          : [
              {
                key: 'up',
                label: labels['up'] ?? '',
                onSelect: (): void => onSprint('up', sprint),
              },
            ]),
        ...(last
          ? []
          : [
              {
                key: 'down',
                label: labels['down'] ?? '',
                onSelect: (): void => onSprint('down', sprint),
              },
            ]),
        {
          key: 'delete',
          label: labels['delete'] ?? '',
          tone: 'danger' as const,
          onSelect: (): void => onSprint('delete', sprint),
        },
      ]
    : []),
]

/** En-tête d'un groupe : le backlog, ou un sprint avec son état, ses dates, ses totaux et les actions de gestion. */
export const GroupHeader = ({
  group,
  canManage,
  plannedFirst,
  plannedLast,
  onSprint,
}: GroupHeaderProps): ReactElement => {
  const { t } = useTranslation('planning')
  const sprint: Sprint | null = group.sprint
  const totals: ReactElement = (
    <span className={classes['groupMeta']}>
      <Totals
        tickets={group.total}
        points={group.points}
      />
    </span>
  )

  if (sprint === null) {
    return (
      <Box className={classes['groupHead']}>
        <Box className={classes['groupTitle']}>
          <SectionTitle level={3}>{t('backlog.group.backlog')}</SectionTitle>
          {totals}
        </Box>
      </Box>
    )
  }
  const labels: Record<string, string> = {
    edit: t('backlog.sprint.menu.edit', { name: sprint.name }),
    up: t('backlog.sprint.menu.up', { name: sprint.name }),
    down: t('backlog.sprint.menu.down', { name: sprint.name }),
    delete: t('backlog.sprint.menu.delete', { name: sprint.name }),
  }

  return (
    <Box className={classes['groupHead']}>
      <Box className={classes['groupTitle']}>
        <SectionTitle level={3}>{sprint.name}</SectionTitle>
        <StatusBadge tone={sprint.state === 'active' ? 'ok' : 'neutral'}>
          {t(`backlog.sprint.state.${sprint.state}`)}
        </StatusBadge>
        <span className={classes['groupMeta']}>
          {sprint.startDate !== null && sprint.endDate !== null
            ? t('backlog.group.dates', {
                start: formatLongDate(sprint.startDate),
                end: formatLongDate(sprint.endDate),
              })
            : t('backlog.group.noDates')}
        </span>
        {totals}
      </Box>
      {canManage && (
        <Box className={classes['groupActions']}>
          {sprint.state === 'planned' && (
            <PrimaryButton
              size="sm"
              onClick={(): void => onSprint('start', sprint)}
            >
              {t('backlog.sprint.start')}
            </PrimaryButton>
          )}
          {sprint.state === 'active' && (
            <SecondaryButton
              size="sm"
              onClick={(): void => onSprint('complete', sprint)}
            >
              {t('backlog.sprint.complete')}
            </SecondaryButton>
          )}
          <ActionMenu
            label={t('backlog.sprint.menu.label', { name: sprint.name })}
            items={sprintMenu(sprint, plannedFirst, plannedLast, labels, onSprint)}
          />
        </Box>
      )}
      {sprint.goal !== '' && <p className={classes['goal']}>{sprint.goal}</p>}
    </Box>
  )
}
