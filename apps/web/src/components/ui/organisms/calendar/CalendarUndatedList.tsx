// -- Imports bibliothèques --
import { useId, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useDroppable } from '@dnd-kit/core'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/organisms/calendar/Calendar.module.css'
import { CalendarItemChip } from '@/components/ui/organisms/calendar/CalendarItemChip'
import type {
  CalendarItem,
  CalendarUndatedListProps,
} from '@/components/ui/organisms/types/calendar.types'

/**
 * Les éléments sans date, dans une liste repliable à côté de la grille : son total, les premiers éléments (qui se
 * glissent sur un jour) et un pied de liste. Repliée, elle ne garde que son bouton.
 */
export const CalendarUndatedList = ({ undated }: CalendarUndatedListProps): ReactElement => {
  const { t } = useTranslation()
  const [open, setOpen] = useState<boolean>(true)
  const panelId: string = useId()
  // Une zone de dépôt sans date : y lâcher un élément ne fait rien, sans annoncer de jour.
  const { setNodeRef } = useDroppable({ id: 'undated', data: { date: null } })

  return (
    <Box
      ref={setNodeRef}
      component="aside"
      className={classes['undated']}
      data-open={open ? '' : undefined}
      aria-label={undated.title}
    >
      <button
        type="button"
        className={classes['undatedToggle']}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={(): void => setOpen((value: boolean): boolean => !value)}
      >
        <Icon
          name="chevD"
          className={classes['toggleIcon']}
        />
        <span>{undated.title}</span>
        <span className={classes['undatedTotal']}>{undated.total}</span>
      </button>
      <Box
        id={panelId}
        hidden={!open}
        className={classes['undatedBody']}
      >
        {undated.items.length === 0 ? (
          <p className={classes['note']}>{t('calendar.undatedEmpty')}</p>
        ) : (
          <ul className={classes['list']}>
            {undated.items.map((item: CalendarItem): ReactElement => (
              <li key={item.id}>
                <CalendarItemChip
                  item={item}
                  tabbable
                  dragId={`undated:${item.id}`}
                />
              </li>
            ))}
          </ul>
        )}
        {undated.total > undated.items.length && (
          <p className={classes['note']}>
            {t('calendar.undatedMore', { shown: undated.items.length, total: undated.total })}
          </p>
        )}
        {undated.footer}
      </Box>
    </Box>
  )
}
