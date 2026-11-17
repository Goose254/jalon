// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/organisms/layouts/shell/Shell.module.css'
import type { BreadcrumbItem, BreadcrumbProps } from '@/components/ui/organisms/types/layout.types'

/**
 * Fil d'Ariane : les entrées qui ont une adresse sont des liens, la dernière est la page courante. Faute de place,
 * les entrées du milieu se coupent d'abord ; la première et la dernière restent lisibles.
 */
export const Breadcrumb = ({ items }: BreadcrumbProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <Box
      component="nav"
      aria-label={t('shell.crumbs.label')}
      className={classes['crumbs']}
      data-topbar="crumbs"
    >
      <ol className={classes['crumbsList']}>
        {items.map((item: BreadcrumbItem, index: number): ReactElement => {
          const current: boolean = index === items.length - 1

          return (
            <li
              key={`${index}-${item.label}`}
              className={classes['crumb']}
              aria-current={current ? 'page' : undefined}
              title={item.label}
            >
              {item.to !== undefined && !current ? (
                <Link to={item.to}>{item.label}</Link>
              ) : (
                item.label
              )}
            </li>
          )
        })}
      </ol>
    </Box>
  )
}
