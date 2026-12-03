// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { BandedRule } from '@/components/ui/atoms/feedback/BandedRule'
import classes from '@/components/ui/molecules/cards/Cards.module.css'
import type { PageHeaderProps } from '@/components/ui/molecules/types/card.types'

/** En-tête de page : ligne d'appoint, titre, règle rayée, phrase d'explication, et un emplacement d'actions à droite. */
export const PageHeader = ({
  title,
  subtitle,
  eyebrow,
  actions,
}: PageHeaderProps): ReactElement => {
  return (
    <Box
      component="header"
      className={classes['pageHead']}
    >
      <Box className={classes['pageHeadMain']}>
        {eyebrow && <Box className={classes['pageEyebrow']}>{eyebrow}</Box>}
        <h1 className={classes['pageTitle']}>{title}</h1>
        <BandedRule />
        {subtitle && <p className={classes['pageSubtitle']}>{subtitle}</p>}
      </Box>
      {actions && <Box className={classes['pageActions']}>{actions}</Box>}
    </Box>
  )
}
