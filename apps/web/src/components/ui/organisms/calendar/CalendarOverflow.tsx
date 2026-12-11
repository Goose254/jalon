// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Popover } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/organisms/calendar/Calendar.module.css'
import { CalendarItemChip } from '@/components/ui/organisms/calendar/CalendarItemChip'
import {
  CalendarContext,
  useCalendarContext,
} from '@/components/ui/organisms/calendar/calendarContext'
import type {
  CalendarContextValue,
  CalendarItem,
  CalendarOverflowProps,
} from '@/components/ui/organisms/types/calendar.types'
import { formatFullDate } from '@/utils/calendarDate.utils'
import { capitalizeFirst } from '@/utils/date.utils'

/** « + n autres » : ouvre la journée entière dans une bulle, le focus piégé dedans et rendu au bouton à la fermeture. */
export const CalendarOverflow = ({
  date,
  items,
  hidden,
  tabbable,
}: CalendarOverflowProps): ReactElement => {
  const { t } = useTranslation()
  const [opened, setOpened] = useState<boolean>(false)
  const context: CalendarContextValue = useCalendarContext()
  const title: string = capitalizeFirst(formatFullDate(date))
  const request = context.onRequestMove
  // Le choix d'une date s'ouvre dans une boîte : la bulle se ferme d'abord pour lui laisser le focus.
  const inner: CalendarContextValue = {
    ...context,
    onRequestMove:
      request === undefined
        ? undefined
        : (item: CalendarItem): void => {
            setOpened(false)
            request(item)
          },
  }

  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-start"
      trapFocus
      returnFocus
      withinPortal
      transitionProps={{ duration: 0 }}
      classNames={{ dropdown: classes['popover'] }}
    >
      <Popover.Target>
        <button
          type="button"
          className={classes['more']}
          tabIndex={tabbable ? 0 : -1}
          aria-expanded={opened}
          aria-label={t('calendar.moreLabel', { count: hidden, date: title })}
          onClick={(): void => setOpened((open: boolean): boolean => !open)}
        >
          {t('calendar.more', { count: hidden })}
        </button>
      </Popover.Target>
      <Popover.Dropdown
        role="dialog"
        aria-label={title}
      >
        <p className={classes['popoverTitle']}>{title}</p>
        <CalendarContext.Provider value={inner}>
          <ul className={classes['list']}>
            {items.map((item: CalendarItem): ReactElement => (
              <li key={item.id}>
                <CalendarItemChip
                  item={item}
                  tabbable
                />
              </li>
            ))}
          </ul>
        </CalendarContext.Provider>
      </Popover.Dropdown>
    </Popover>
  )
}
