// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { SubNav } from '@/components/ui/molecules/navigation/SubNav'
import type { SubNavItem } from '@/components/ui/molecules/types/navigation.types'
import classes from '@/pages/account/Account.module.css'
import { ACCOUNT_SECTIONS } from '@/router/constants'
import { MOTION_CLASS } from '@/theme/motion'

/** Sections de l'espace « Mon compte », dans l'ordre de la navigation. */
const SECTIONS: readonly (keyof typeof ACCOUNT_SECTIONS)[] = [
  'profile',
  'security',
  'notifications',
  'preferences',
]

/** Espace « Mon compte » : titre, navigation verticale des sections et section courante, seule à s'animer quand on change de section. */
export const AccountArea = (): ReactElement => {
  const { t } = useTranslation('account')
  const { pathname } = useLocation()
  const items: SubNavItem[] = SECTIONS.map(
    (section: keyof typeof ACCOUNT_SECTIONS): SubNavItem => ({
      value: ACCOUNT_SECTIONS[section],
      label: t(`area.sections.${section}`),
      to: `/compte/${ACCOUNT_SECTIONS[section]}`,
    }),
  )

  return (
    <>
      <PageHeader
        title={t('area.title')}
        subtitle={t('area.subtitle')}
      />
      <Box className={classes['layout']}>
        <SubNav
          label={t('area.navLabel')}
          items={items}
        />
        <Box
          key={pathname}
          className={`${classes['body']} ${MOTION_CLASS.fade}`}
        >
          <Outlet />
        </Box>
      </Box>
    </>
  )
}
