// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import classes from '@/pages/projects/tickets/list/List.module.css'
import type { TicketsMoreProps } from '@/pages/projects/tickets/list/list.types'

/** Pied d'une liste à curseur : le nombre de tickets affichés, annoncé, et « Charger plus » tant qu'il y en a. */
export const TicketsMore = ({
  count,
  hasNext,
  loading,
  onMore,
}: TicketsMoreProps): ReactElement | null => {
  const { t } = useTranslation('tickets')

  if (count === 0) {
    return null
  }

  return (
    <Box className={classes['more']}>
      <p
        className={classes['count']}
        role="status"
      >
        {t('list.shown', { count })}
      </p>
      {hasNext && (
        <SecondaryButton
          loading={loading}
          onClick={onMore}
        >
          {t('list.loadMore')}
        </SecondaryButton>
      )}
    </Box>
  )
}
