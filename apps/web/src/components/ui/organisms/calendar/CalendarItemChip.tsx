// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useDraggable } from '@dnd-kit/core'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/organisms/calendar/Calendar.module.css'
import { useCalendarContext } from '@/components/ui/organisms/calendar/calendarContext'
import { edgeStyle } from '@/components/ui/organisms/calendar/calendarLayout.utils'
import type { CalendarItemChipProps } from '@/components/ui/organisms/types/calendar.types'

/**
 * Un élément du calendrier sur une ligne : liseré de l'epic, icône, repère entier et titre rogné. Le lien est un
 * lien ordinaire (clic du milieu, nouvel onglet). L'état, « terminé » et « en retard » sont dits en texte aux lecteurs
 * d'écran ; le retard porte aussi une icône, l'élément terminé est barré. Un élément déplaçable se glisse à la souris
 * (`dragId`) et propose le bouton qui ouvre le choix d'une date, l'alternative au clavier et au doigt.
 */
export const CalendarItemChip = ({
  item,
  tabbable,
  dragId,
}: CalendarItemChipProps): ReactElement => {
  const { t } = useTranslation()
  const { draggable, moveLabel, onRequestMove } = useCalendarContext()
  const canDrag: boolean = draggable && item.movable && dragId !== undefined
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: dragId ?? `static:${item.id}`,
    data: { item },
    disabled: !canDrag,
  })
  const tabIndex: number = tabbable ? 0 : -1

  return (
    <Box
      ref={setNodeRef}
      className={classes['chip']}
      data-done={item.done ? '' : undefined}
      data-overdue={item.overdue ? '' : undefined}
      data-edge={item.edge === null ? undefined : ''}
      data-tone={item.tone}
      data-dragging={isDragging ? '' : undefined}
      style={edgeStyle(item.edge)}
    >
      <Link
        to={item.href}
        className={classes['chipLink']}
        tabIndex={tabIndex}
        title={`${item.label} ${item.title} (${item.statusLabel})`}
        {...(canDrag ? listeners : {})}
      >
        <span className={classes['chipHead']}>
          {item.icon}
          <span className={classes['chipKey']}>{item.label}</span>
        </span>
        <span className={classes['chipTitle']}>{item.title}</span>
        <span className="jl-sr-only">
          {`, ${item.statusLabel}`}
          {item.done ? `, ${t('calendar.done')}` : ''}
          {item.overdue ? `, ${t('calendar.overdue')}` : ''}
        </span>
      </Link>
      {/* En retard, l'icône prend la place de la pastille d'état : la clé garde sa largeur. */}
      {!item.overdue && (
        <span
          className={classes['chipTone']}
          aria-hidden="true"
        />
      )}
      {item.overdue && (
        <span
          className={classes['chipLate']}
          title={t('calendar.overdue')}
          aria-hidden="true"
        >
          <Icon name="warn" />
        </span>
      )}
      {item.movable && onRequestMove !== undefined && (
        <button
          type="button"
          className={classes['chipMove']}
          tabIndex={tabIndex}
          aria-label={`${moveLabel} : ${item.label}`}
          title={moveLabel}
          onClick={(): void => onRequestMove(item)}
        >
          <Icon name="clock" />
        </button>
      )}
    </Box>
  )
}
