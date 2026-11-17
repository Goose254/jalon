// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { useTransitionRoute } from '@/pages/projects/settings/workflow/useTransitionRoute'
import type { TransitionsTableProps } from '@/pages/projects/settings/workflow/workflow.types'
import { namedRoles, sortedTransitions } from '@/pages/projects/settings/workflow/workflow.utils'
import type { Transition } from '@/types/workflow/workflow.types'

/** Transitions en toutes lettres : le passage, son nom et qui peut le faire. */
export const TransitionsTable = ({
  transitions,
  statuses,
  roles,
  onEdit,
  onDelete,
}: TransitionsTableProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const routeOf = useTransitionRoute(statuses)

  const whoOf = (transition: Transition): string => {
    if (transition.roleIds.length === 0) {
      return t('workflow.transitions.everyone')
    }
    const { names, unknown } = namedRoles(transition.roleIds, roles)

    return [
      ...names,
      ...(unknown > 0 ? [t('workflow.transitions.unknownRoles', { count: unknown })] : []),
    ].join(', ')
  }

  const columns: DataTableColumn<Transition>[] = [
    {
      key: 'route',
      header: t('workflow.transitions.table.route'),
      render: (transition: Transition): ReactElement => (
        <span>
          <span className={classes['name']}>{routeOf(transition)}</span>
          <span className={classes['sub']}>{transition.name}</span>
        </span>
      ),
    },
    {
      key: 'who',
      header: t('workflow.transitions.table.who'),
      muted: true,
      render: whoOf,
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('workflow.transitions.table.actions')}</span>,
      align: 'right',
      render: (transition: Transition): ReactElement => (
        <Box className={classes['rowActions']}>
          <DefaultButton
            size="sm"
            aria-label={t('workflow.transitions.edit', { name: transition.name })}
            onClick={(): void => onEdit(transition)}
          >
            {t('common.edit')}
          </DefaultButton>
          <DangerButton
            size="sm"
            aria-label={t('workflow.transitions.delete', { name: transition.name })}
            onClick={(): void => onDelete(transition)}
          >
            {t('common.delete')}
          </DangerButton>
        </Box>
      ),
    },
  ]

  return (
    <DataTable
      embedded
      columns={columns}
      rows={sortedTransitions(transitions, statuses)}
      getRowKey={(transition: Transition): string => transition.id}
      caption={t('workflow.transitions.table.caption')}
      emptyState={
        <EmptyState
          title={t('workflow.transitions.empty.title')}
          description={t('workflow.transitions.empty.text')}
        />
      }
    />
  )
}
