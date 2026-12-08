// -- Imports bibliothèques --
import type { KeyboardEvent, MouseEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { EpicColor } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ToneSwatches } from '@/components/ui/molecules/pickers/ToneSwatches'
import { useIssueMutations } from '@/hooks/issues/useIssueMutations'
import classes from '@/pages/projects/epics/Epics.module.css'
import type { EpicColorCellProps } from '@/pages/projects/epics/epics.types'

/**
 * Couleur d'un epic changée depuis le tableau : chaque pastille enregistre aussitôt, à partir de la version lue avec
 * la liste. Les clics et les touches restent dans la cellule : ils n'ouvrent pas l'epic.
 */
export const EpicColorCell = ({ projectId, epic }: EpicColorCellProps): ReactElement => {
  const { t } = useTranslation('releases')
  const { update } = useIssueMutations(projectId, epic.number)

  return (
    <Box
      className={classes['color']}
      onClick={(event: MouseEvent<HTMLDivElement>): void => event.stopPropagation()}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>): void => event.stopPropagation()}
    >
      <ToneSwatches
        label={t('epics.color.label', { key: epic.key })}
        noneLabel={t('epics.color.none')}
        value={epic.epicColor}
        compact
        onChange={(epicColor: EpicColor | null): void => {
          if (!update.isPending && epicColor !== epic.epicColor) {
            update.mutate({ patch: { epicColor }, version: epic.version })
          }
        }}
      />
      {update.isError && (
        <p
          className={classes['colorError']}
          role="alert"
        >
          {t('epics.color.failed')}
        </p>
      )}
    </Box>
  )
}
