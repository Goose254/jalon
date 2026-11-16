// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/organisms/layouts/shell/Shell.module.css'
import type { BreadcrumbProps } from '@/components/ui/organisms/types/layout.types'

/** Fil d'Ariane en texte : la dernière entrée est la page courante. */
export const Breadcrumb = ({ items }: BreadcrumbProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <Box
      component="nav"
      aria-label={t('shell.crumbs.label')}
      className={classes['crumbs']}
    >
      <ol className={classes['crumbsList']}>
        {items.map((item: string, index: number): ReactElement => (
          <li
            key={item}
            className={classes['crumb']}
            aria-current={index === items.length - 1 ? 'page' : undefined}
          >
            {item}
          </li>
        ))}
      </ol>
    </Box>
  )
}
