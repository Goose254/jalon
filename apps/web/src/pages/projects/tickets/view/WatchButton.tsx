// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { useIssueMutations } from '@/hooks/issues/useIssueMutations'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'

/** Suivi du ticket : bascule immédiate (seule mise à jour optimiste de l'écran), avec le nombre d'observateurs. */
export const WatchButton = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue, editing } = context
  const { watch } = useIssueMutations(project.id, issue.number)

  return (
    <DefaultButton
      size="sm"
      aria-pressed={issue.watching}
      onClick={(): void => watch.mutate(!issue.watching, { onError: editing.fail })}
    >
      {issue.watching ? t('view.watch.stop') : t('view.watch.start')}{' '}
      {t('view.watch.count', { count: issue.watcherCount })}
    </DefaultButton>
  )
}
