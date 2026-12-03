// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useArchiveDone } from '@/hooks/issues/useIssueActions'
import classes from '@/pages/projects/board/Board.module.css'
import type { OlderDoneProps } from '@/pages/projects/board/board.types'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'
import { PROJECT_TABS, projectPath } from '@/router/constants'

/**
 * Ce que la colonne terminée replie : le nombre de tickets plus anciens que la fenêtre, le lien vers la liste qui
 * les montre et, pour qui archive, « Archiver les tickets terminés » avec le compte et une confirmation.
 */
export const OlderDone = ({
  projectId,
  column,
  windowDays,
  doneBefore,
  canArchive,
}: OlderDoneProps): ReactElement => {
  const { t } = useTranslation('planning')
  const archive = useArchiveDone(projectId)
  const [confirming, setConfirming] = useState<boolean>(false)
  const query: string = `status=${column.status.id}&doneBefore=${doneBefore}`

  return (
    <span className={classes['beyond']}>
      {t('board.column.older', { count: column.older })}{' '}
      <Link to={`${projectPath(projectId, PROJECT_TABS.tickets)}?${query}`}>
        {t('board.column.seeList')}
      </Link>
      {canArchive && (
        <>
          {' '}
          <button
            type="button"
            className={classes['inlineAction']}
            onClick={(): void => setConfirming(true)}
          >
            {t('board.archive.action')}
          </button>
          <ConfirmDialog
            opened={confirming}
            title={t('board.archive.title', { status: column.status.name })}
            confirmLabel={t('board.archive.confirm', { count: column.older })}
            loading={archive.isPending}
            onCancel={(): void => {
              archive.reset()
              setConfirming(false)
            }}
            onConfirm={(): void =>
              archive.mutate(
                { statusId: column.status.id, days: windowDays },
                { onSuccess: (): void => setConfirming(false) },
              )
            }
          >
            <p>{t('board.archive.text', { count: column.older, days: windowDays })}</p>
            {archive.isError && <TicketError error={archive.error} />}
          </ConfirmDialog>
        </>
      )}
    </span>
  )
}
