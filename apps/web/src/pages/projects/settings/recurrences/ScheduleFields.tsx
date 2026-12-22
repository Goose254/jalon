// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import {
  RECURRENCE_END_KINDS,
  RECURRENCE_FREQUENCIES,
  type RecurrenceEndKind,
  type RecurrenceFrequencyKind,
} from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { timeZoneNames } from '@/pages/account/preferences/timeZones.utils'
import classes from '@/pages/projects/settings/recurrences/Recurrences.module.css'
import type { ScheduleFieldsProps } from '@/pages/projects/settings/recurrences/recurrences.types'
import settingsClasses from '@/pages/projects/settings/shared/Settings.module.css'

const WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5, 6, 7]
const MONTH_DAYS: readonly string[] = Array.from(
  { length: 31 },
  (_: unknown, index: number): string => String(index + 1),
)
/** Au-delà de ce jour, un mois court n'a pas la date choisie. */
const LAST_COMMON_DAY: number = 28

const HOURS: readonly SelectOption[] = Array.from(
  { length: 24 },
  (_: unknown, hour: number): SelectOption => ({
    value: String(hour),
    label: `${String(hour).padStart(2, '0')}:00`,
  }),
)

const EVERY_LABEL = {
  daily: 'recurrences.dialog.everyDays',
  weekly: 'recurrences.dialog.everyWeeks',
  monthly: 'recurrences.dialog.everyMonths',
} as const satisfies Record<RecurrenceFrequencyKind, string>

const END_LABEL = {
  never: 'recurrences.dialog.endNever',
  date: 'recurrences.dialog.endDate',
  count: 'recurrences.dialog.endCount',
} as const satisfies Record<RecurrenceEndKind, string>

/** Calendrier d'une récurrence : fréquence et jours, heure et fuseau, premier jour et fin. */
export const ScheduleFields = ({
  schedule,
  errors,
  onChange,
}: ScheduleFieldsProps): ReactElement => {
  const { t } = useTranslation('projectSettings')

  const zones: SelectOption[] = timeZoneNames(schedule.timeZone).map(
    (name: string): SelectOption => ({ value: name, label: name }),
  )

  return (
    <Box
      component="fieldset"
      className={settingsClasses['group']}
    >
      <legend className={settingsClasses['groupLabel']}>{t('recurrences.dialog.schedule')}</legend>
      <Box className={classes['row']}>
        <SelectField
          label={t('recurrences.dialog.frequency')}
          options={RECURRENCE_FREQUENCIES.map((kind: RecurrenceFrequencyKind): SelectOption => ({
            value: kind,
            label: t(`recurrences.dialog.${kind}`),
          }))}
          value={schedule.kind}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange({ kind: event.currentTarget.value as RecurrenceFrequencyKind })
          }
        />
        <TextField
          label={t(EVERY_LABEL[schedule.kind])}
          inputMode="numeric"
          autoComplete="off"
          value={schedule.every}
          error={errors.every}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            onChange({ every: event.currentTarget.value })
          }
        />
        {schedule.kind === 'monthly' && (
          <SelectField
            label={t('recurrences.dialog.day')}
            hint={
              Number(schedule.day) > LAST_COMMON_DAY ? t('recurrences.dialog.dayHint') : undefined
            }
            options={[
              ...MONTH_DAYS.map((day: string): SelectOption => ({ value: day, label: day })),
              { value: 'last', label: t('recurrences.dialog.dayLast') },
            ]}
            value={schedule.day}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              onChange({ day: event.currentTarget.value })
            }
          />
        )}
      </Box>
      {schedule.kind === 'daily' && (
        <CheckField
          label={t('recurrences.dialog.workingDays')}
          hint={t('recurrences.dialog.workingDaysHint')}
          checked={schedule.workingDays}
          onChange={(workingDays: boolean): void => onChange({ workingDays })}
        />
      )}
      {schedule.kind === 'weekly' && (
        <Box
          component="fieldset"
          className={settingsClasses['group']}
        >
          <legend className={settingsClasses['groupLabel']}>
            {t('recurrences.dialog.weekdays')}
          </legend>
          <Box className={classes['checks']}>
            {WEEKDAYS.map((day: number): ReactElement => (
              <CheckField
                key={day}
                label={t(`recurrences.weekdays.${String(day) as '1'}`)}
                checked={schedule.weekdays.includes(day)}
                onChange={(on: boolean): void =>
                  onChange({
                    weekdays: WEEKDAYS.filter((item: number): boolean =>
                      item === day ? on : schedule.weekdays.includes(item),
                    ),
                  })
                }
              />
            ))}
          </Box>
          {errors.weekdays !== undefined && <p className={classes['error']}>{errors.weekdays}</p>}
        </Box>
      )}
      <Box className={classes['row']}>
        <SelectField
          label={t('recurrences.dialog.hour')}
          options={HOURS}
          value={schedule.hour}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange({ hour: event.currentTarget.value })
          }
        />
        <SelectField
          label={t('recurrences.dialog.timeZone')}
          options={zones}
          value={schedule.timeZone}
          error={errors.timeZone}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange({ timeZone: event.currentTarget.value })
          }
        />
      </Box>
      <Box className={classes['row']}>
        <TextField
          label={t('recurrences.dialog.startDate')}
          type="date"
          value={schedule.startDate}
          error={errors.startDate}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            onChange({ startDate: event.currentTarget.value })
          }
        />
        <SelectField
          label={t('recurrences.dialog.end')}
          options={RECURRENCE_END_KINDS.map((kind: RecurrenceEndKind): SelectOption => ({
            value: kind,
            label: t(END_LABEL[kind]),
          }))}
          value={schedule.endKind}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange({ endKind: event.currentTarget.value as RecurrenceEndKind })
          }
        />
        {schedule.endKind === 'date' && (
          <TextField
            label={t('recurrences.dialog.endDateField')}
            type="date"
            min={schedule.startDate}
            value={schedule.endDate}
            error={errors.endDate}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              onChange({ endDate: event.currentTarget.value })
            }
          />
        )}
        {schedule.endKind === 'count' && (
          <TextField
            label={t('recurrences.dialog.endCountField')}
            inputMode="numeric"
            autoComplete="off"
            value={schedule.endCount}
            error={errors.count}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              onChange({ endCount: event.currentTarget.value })
            }
          />
        )}
      </Box>
    </Box>
  )
}
