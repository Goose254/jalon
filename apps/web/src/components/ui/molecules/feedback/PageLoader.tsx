// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { LogoMark } from '@/components/ui/atoms/brand/LogoMark'
import classes from '@/components/ui/molecules/feedback/Feedback.module.css'

/** Chargement pleine page, discret : la marque apparaît en fondu après un court délai, sans rien qui tourne. */
export const PageLoader = (): ReactElement => {
  const { t } = useTranslation()

  return (
    <Box
      className={classes['loader']}
      role="status"
    >
      <LogoMark size={48} />
      <span className="jl-sr-only">{t('ui.loading')}</span>
    </Box>
  )
}
