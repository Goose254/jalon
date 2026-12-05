// -- Imports bibliothèques --
import { memo, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import type { ActionMenuItem } from '@/components/ui/molecules/types/menu.types'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import type {
  MoveTarget,
  RowAction,
  RowActionButton,
  RowActionsProps,
} from '@/pages/projects/backlog/backlog.types'

const ACTIONS: readonly RowActionButton[] = [
  { action: 'top', icon: 'toTop' },
  { action: 'up', icon: 'chevU' },
  { action: 'down', icon: 'chevD' },
  { action: 'bottom', icon: 'toBottom' },
]

/**
 * Boutons d'une ligne : monter, descendre, en haut, en bas (avec le droit de classer) et le menu « Déplacer vers »
 * (avec celui de planifier). Ils donnent au clavier tout ce que le glisser donne à la souris.
 */
const RowActionsView = ({
  issue,
  first,
  last,
  more,
  canRank,
  targets,
  onRank,
  onMoveTo,
}: RowActionsProps): ReactElement => {
  const { t } = useTranslation('planning')
  const disabledFor = (action: RowAction): boolean =>
    action === 'up' || action === 'top' ? first : last && !more

  return (
    <Box className={classes['rowActions']}>
      {canRank && (
        <Box className={classes['rowRank']}>
          {ACTIONS.map(({ action, icon }: RowActionButton): ReactElement => (
            <button
              key={action}
              type="button"
              id={`rowact-${issue.id}-${action}`}
              className={classes['iconButton']}
              disabled={disabledFor(action)}
              aria-label={t(`backlog.row.${action}Named`, { key: issue.key })}
              title={t(`backlog.row.${action}`)}
              onClick={(): void => onRank(issue, action)}
            >
              <Icon name={icon} />
            </button>
          ))}
        </Box>
      )}
      {targets.length > 0 && (
        <Box className={classes['rowMenu']}>
          <ActionMenu
            label={t('backlog.row.moveTo', { key: issue.key })}
            items={targets.map((target: MoveTarget): ActionMenuItem => ({
              key: target.key,
              label: t('backlog.row.moveToTarget', { name: target.label }),
              onSelect: (): void => onMoveTo(issue, target.key),
            }))}
          />
        </Box>
      )}
    </Box>
  )
}

export const RowActions = memo(RowActionsView)
