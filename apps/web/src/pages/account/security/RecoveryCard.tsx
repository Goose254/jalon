// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { RecoveryDialog } from '@/pages/account/security/RecoveryDialog'
import classes from '@/pages/account/security/Security.module.css'
import type { SummaryCardProps } from '@/pages/account/security/types'

/** Codes de récupération : combien il en reste, et la régénération qui invalide les anciens. */
export const RecoveryCard = ({ summary }: SummaryCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const [open, setOpen] = useState<boolean>(false)

  return (
    <Card
      title={t('recovery.title')}
      description={t('recovery.left', { count: summary.recoveryCodesLeft })}
      action={
        <DefaultButton
          size="sm"
          onClick={(): void => setOpen(true)}
        >
          {t('recovery.regenerate')}
        </DefaultButton>
      }
    >
      <CardBody>
        <p className={classes['note']}>{t('recovery.warning')}</p>
      </CardBody>
      {open && <RecoveryDialog onClose={(): void => setOpen(false)} />}
    </Card>
  )
}
