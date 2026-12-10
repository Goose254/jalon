// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { AddBlockMenu } from '@/pages/home/layout/AddBlockMenu'
import classes from '@/pages/home/layout/HomeLayout.module.css'
import type { CustomiseBarProps } from '@/pages/home/layout/layout.types'

/** La barre du mode « Personnaliser » : ajouter un bloc, rétablir la disposition d'origine, annuler ou terminer. */
export const CustomiseBar = ({ customise }: CustomiseBarProps): ReactElement => {
  const { t } = useTranslation('overview')

  return (
    <Box className={classes['notice']}>
      <p className={classes['hint']}>{t('home.customise.hint')}</p>
      <Box className={classes['toolbar']}>
        <AddBlockMenu
          layout={customise.layout}
          onAdd={customise.add}
        />
        <DefaultButton
          size="sm"
          onClick={customise.reset}
        >
          {t('home.customise.reset')}
        </DefaultButton>
        <SecondaryButton
          size="sm"
          onClick={customise.cancel}
          disabled={customise.saving}
        >
          {t('home.customise.cancel')}
        </SecondaryButton>
        <PrimaryButton
          size="sm"
          onClick={customise.save}
          loading={customise.saving}
        >
          {t('home.customise.done')}
        </PrimaryButton>
      </Box>
      {customise.failed && <InlineAlert tone="danger">{t('home.customise.failed')}</InlineAlert>}
    </Box>
  )
}
