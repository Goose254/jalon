// -- Imports bibliothèques --
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { useIssueMutations } from '@/hooks/issues/useIssueMutations'
import type { IssueEditing, PendingSubtasks } from '@/pages/projects/tickets/view/view.types'
import { parseSubtasksRefusal } from '@/schemas/issues/actions.schemas'
import { ApiClientError } from '@/services/api/client'
import { reasonOf } from '@/services/api/error.utils'
import type { Issue, IssuePatch } from '@/types/issues/issues.types'

/**
 * Écritures d'un ticket : toutes partent de la version la plus récente en cache. Sur un refus `stale` le
 * cache est déjà revenu à la version du serveur (voir la mutation) ; l'écran n'a plus qu'à le dire, et les
 * saisies en cours restent là où elles sont, à enregistrer de nouveau.
 */
export const useIssueEditing = (projectId: string, issue: Issue): IssueEditing => {
  const { t } = useTranslation('tickets')
  const { update, transition } = useIssueMutations(projectId, issue.number)
  const [error, setError] = useState<Error | null>(null)
  const [stale, setStale] = useState<boolean>(false)
  const [announcement, setAnnouncement] = useState<string>('')
  const [pending, setPending] = useState<PendingSubtasks | null>(null)
  const version = useRef<number>(issue.version)
  useEffect((): void => {
    version.current = issue.version
  })

  const settle = async (write: () => Promise<unknown>, transitionId?: string): Promise<boolean> => {
    setError(null)
    try {
      await write()
      setStale(false)
      setPending(null)
      setAnnouncement(t('view.saved'))

      return true
    } catch (failure: unknown) {
      const reason: Error = failure instanceof Error ? failure : new Error('write')
      const refusal =
        reasonOf(reason) === 'subtasks_not_done' && reason instanceof ApiClientError
          ? parseSubtasksRefusal(reason.payload)
          : null
      if (refusal !== null && transitionId !== undefined) {
        setPending({ transitionId, refusal })
      } else if (reasonOf(reason) === 'stale') {
        setStale(true)
        setAnnouncement(t('view.staleAnnouncement'))
      } else {
        setError(reason)
      }

      return false
    }
  }

  return {
    patch: (patch: IssuePatch): Promise<boolean> =>
      settle((): Promise<Issue> => update.mutateAsync({ patch, version: version.current })),
    move: (transitionId: string, confirmSubtasks?: boolean): Promise<boolean> =>
      settle(
        (): Promise<Issue> =>
          transition.mutateAsync({
            transitionId,
            version: version.current,
            ...(confirmSubtasks === true ? { confirmSubtasks } : {}),
          }),
        transitionId,
      ),
    subtasksRefusal: pending,
    dismissSubtasksRefusal: (): void => setPending(null),
    saving: update.isPending || transition.isPending,
    error,
    stale,
    dismissStale: (): void => setStale(false),
    announcement,
    clearError: (): void => setError(null),
    fail: setError,
  }
}
