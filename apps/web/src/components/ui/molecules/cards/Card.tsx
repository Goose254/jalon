// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box, Paper } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import classes from '@/components/ui/molecules/cards/Cards.module.css'
import type { CardProps } from '@/components/ui/molecules/types/card.types'

/** Carte : en-tête (titre, phrase, action) puis contenu libre ; les lignes `CardRow` s'y empilent. */
export const Card = ({
  title,
  headingLevel = 2,
  titleBadge,
  description,
  action,
  children,
}: CardProps): ReactElement => {
  return (
    <Paper
      component="section"
      className={classes['card']}
    >
      {(title || action) && (
        <Box className={classes['head']}>
          <Box>
            {title && titleBadge !== undefined ? (
              <Box className={classes['titleRow']}>
                <SectionTitle level={headingLevel}>{title}</SectionTitle>
                {titleBadge}
              </Box>
            ) : (
              title && <SectionTitle level={headingLevel}>{title}</SectionTitle>
            )}
            {description && <p className={classes['description']}>{description}</p>}
          </Box>
          {action}
        </Box>
      )}
      {children}
    </Paper>
  )
}
