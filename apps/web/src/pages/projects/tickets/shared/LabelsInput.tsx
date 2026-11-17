// -- Imports bibliothèques --
import { useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { ISSUE_LABELS_MAX, ISSUE_LABEL_MAX_LENGTH } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import type { LabelsInputProps } from '@/pages/projects/tickets/shared/shared.types'

/** Saisie d'étiquettes : Entrée ou virgule en ajoute une, chaque pastille se retire. */
export const LabelsInput = ({
  labels,
  onChange,
  autoFocus = false,
}: LabelsInputProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const [draft, setDraft] = useState<string>('')

  // Ajoute des étiquettes : rognées, sans doublon à la casse près, dans la limite du ticket.
  const add = (names: readonly string[]): void => {
    const next: string[] = [...labels]
    for (const raw of names) {
      const name: string = raw.trim().slice(0, ISSUE_LABEL_MAX_LENGTH)
      const known: boolean = next.some(
        (label: string): boolean => label.toLowerCase() === name.toLowerCase(),
      )
      if (name !== '' && !known && next.length < ISSUE_LABELS_MAX) {
        next.push(name)
      }
    }
    if (next.length !== labels.length) {
      onChange(next)
    }
  }

  return (
    <Box>
      <TextField
        label={t('fields.labels')}
        hint={t('fields.labelsHint')}
        value={draft}
        autoFocus={autoFocus}
        maxLength={ISSUE_LABEL_MAX_LENGTH}
        onChange={(event: ChangeEvent<HTMLInputElement>): void => {
          const parts: string[] = event.currentTarget.value.split(',')
          setDraft(parts.pop() ?? '')
          add(parts)
        }}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
          if (event.key === 'Enter') {
            event.preventDefault()
            add([draft])
            setDraft('')
          }
        }}
        onBlur={(): void => {
          add([draft])
          setDraft('')
        }}
      />
      {labels.length > 0 && (
        <ul
          className={classes['chips']}
          style={{ padding: 0, margin: 0, listStyle: 'none' }}
        >
          {labels.map((label: string): ReactElement => (
            <li
              key={label}
              className={classes['chip']}
            >
              {label}
              <button
                type="button"
                className={classes['chipRemove']}
                aria-label={t('fields.removeLabel', { label })}
                onClick={(): void =>
                  onChange(labels.filter((other: string): boolean => other !== label))
                }
              >
                <Icon name="x" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Box>
  )
}
