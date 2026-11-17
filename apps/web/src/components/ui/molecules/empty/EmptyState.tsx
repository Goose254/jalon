// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { MarkerPath } from '@/components/ui/atoms/brand/MarkerPath'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import classes from '@/components/ui/molecules/navigation/Navigation.module.css'
import type { EmptyStateProps } from '@/components/ui/molecules/types/navigation.types'

/** État vide honnête : un chemin de repères, un titre, une phrase et des actions. */
export const EmptyState = ({ title, description, actions }: EmptyStateProps): ReactElement => {
  return (
    <Box className={classes['empty']}>
      <MarkerPath
        width={420}
        height={200}
        scale={0.42}
        horizon
        tone="subtle"
        className={classes['emptyArt']}
      />
      <SectionTitle
        level={2}
        className={classes['emptyTitle']}
      >
        {title}
      </SectionTitle>
      {description && <p className={classes['emptyText']}>{description}</p>}
      {actions && <Box className={classes['emptyActions']}>{actions}</Box>}
    </Box>
  )
}
