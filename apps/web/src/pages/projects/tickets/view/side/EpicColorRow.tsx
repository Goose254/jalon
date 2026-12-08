// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { EPIC_COLORS, type EpicColor } from '@jalon/shared'

// -- Imports internes --
import { EpicBadge } from '@/components/ui/atoms/feedback/EpicBadge'
import { ToneSwatches } from '@/components/ui/molecules/pickers/ToneSwatches'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import viewClasses from '@/pages/projects/tickets/view/View.module.css'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'

/**
 * Couleur de la pastille d'un epic : les pastilles de la palette pour qui peut modifier le ticket, chaque choix
 * enregistré aussitôt ; sinon la pastille de l'epic telle que les autres écrans la montrent.
 */
export const EpicColorRow = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { issue, access, editing } = context
  const label: string = t('fields.epicColor')

  return (
    <>
      <dt className={viewClasses['fieldLabel']}>{label}</dt>
      <dd className={viewClasses['fieldValue']}>
        {access.edit ? (
          <ToneSwatches
            label={label}
            noneLabel={t('fields.noEpicColor')}
            colors={EPIC_COLORS}
            value={issue.epicColor}
            onChange={(color: EpicColor | null): void => {
              // Actives pendant l'écriture pour garder le focus : un choix fait entre-temps est ignoré.
              if (!editing.saving && color !== issue.epicColor) {
                void editing.patch({ epicColor: color })
              }
            }}
          />
        ) : issue.epicColor === null ? (
          <span className={classes['muted']}>{t('fields.noEpicColor')}</span>
        ) : (
          <EpicBadge color={issue.epicColor}>{issue.title}</EpicBadge>
        )}
      </dd>
    </>
  )
}
