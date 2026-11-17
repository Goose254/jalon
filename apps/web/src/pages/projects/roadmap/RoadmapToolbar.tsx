// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import classes from '@/pages/projects/roadmap/Roadmap.module.css'
import type { RoadmapToolbarProps, RoadmapZoom } from '@/pages/projects/roadmap/roadmap.types'

/** Réglages de la ligne de temps : l'échelle (trimestre ou année) et le retour à aujourd'hui. */
export const RoadmapToolbar = ({ zoom, onZoom, onToday }: RoadmapToolbarProps): ReactElement => {
  const { t } = useTranslation('releases')

  return (
    <Box
      className={classes['toolbar']}
      role="group"
      aria-label={t('roadmap.toolbar')}
    >
      <SegmentedFilter
        label={t('roadmap.zoom')}
        value={zoom}
        options={[
          { value: 'quarter', label: t('roadmap.quarter') },
          { value: 'year', label: t('roadmap.year') },
        ]}
        onChange={(value: string): void => onZoom(value as RoadmapZoom)}
      />
      <DefaultButton onClick={onToday}>{t('roadmap.today')}</DefaultButton>
    </Box>
  )
}
