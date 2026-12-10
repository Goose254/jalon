// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/meters/Meters.module.css'
import type { MeterSegment, SegmentedBarProps } from '@/components/ui/molecules/types/meter.types'

/**
 * Barre segmentée : une part par segment, de largeur proportionnelle, et sa légende en mots. La barre est décorative,
 * la légende en est le texte équivalent : chaque part y porte son nom et sa valeur.
 */
export const SegmentedBar = ({ segments }: SegmentedBarProps): ReactElement => {
  return (
    <Box className={classes['segmented']}>
      <span
        className={classes['track']}
        aria-hidden="true"
      >
        {segments
          .filter((segment: MeterSegment): boolean => segment.value > 0)
          .map((segment: MeterSegment): ReactElement => (
            <span
              key={segment.key}
              className={classes['part']}
              data-tone={segment.tone}
              style={{ flexGrow: segment.value }}
            />
          ))}
      </span>
      <ul className={classes['legend']}>
        {segments.map((segment: MeterSegment): ReactElement => (
          <li
            key={segment.key}
            className={classes['legendItem']}
          >
            <span
              className={classes['swatch']}
              data-tone={segment.tone}
              aria-hidden="true"
            />
            <span className={classes['legendLabel']}>{segment.label}</span>
            <span className={classes['legendValue']}>{segment.valueText}</span>
          </li>
        ))}
      </ul>
    </Box>
  )
}
