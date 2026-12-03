// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useTargetStatusesQuery } from '@/hooks/planning/usePlanningQueries'
import classes from '@/pages/projects/board/Board.module.css'
import type { MoveDialogProps } from '@/pages/projects/board/board.types'
import type { BoardColumn } from '@/types/planning/board.types'

/**
 * Menu « Déplacer » d'une carte : les statuts que la personne peut atteindre, au clavier comme à la souris.
 * Les statuts hors de portée restent listés, grisés, pour que la liste soit celle du tableau.
 */
export const MoveDialog = ({
  projectId,
  issue,
  columns,
  onClose,
  onChoose,
}: MoveDialogProps): ReactElement => {
  const { t } = useTranslation('planning')
  const targets = useTargetStatusesQuery(projectId, issue)
  const allowed: ReadonlySet<string> = new Set(targets.data ?? [])

  return (
    <ConfirmDialog
      opened={issue !== null}
      title={t('board.move.title', { key: issue?.key ?? '' })}
      confirmLabel=""
      hideConfirm
      cancelLabel={t('board.move.close')}
      onConfirm={onClose}
      onCancel={onClose}
    >
      {targets.isError && <InlineAlert tone="danger">{t('board.move.failed')}</InlineAlert>}
      {targets.isPending && issue !== null && (
        <LoadingState
          variant="inline"
          label={t('board.move.loading')}
        />
      )}
      {issue !== null && targets.data !== undefined && (
        <>
          <p className={classes['moveHint']}>
            {t('board.move.hint', { status: issue.status.name })}
          </p>
          <ul className={classes['moveList']}>
            {columns
              .filter((column: BoardColumn): boolean => column.status.id !== issue.status.id)
              .map((column: BoardColumn): ReactElement => {
                const open: boolean = allowed.has(column.status.id)

                return (
                  <li key={column.status.id}>
                    <DefaultButton
                      fullWidth
                      disabled={!open}
                      onClick={(): void => onChoose(issue, column.status.id)}
                    >
                      {open
                        ? column.status.name
                        : t('board.move.notAllowed', { name: column.status.name })}
                    </DefaultButton>
                  </li>
                )
              })}
          </ul>
        </>
      )}
    </ConfirmDialog>
  )
}
