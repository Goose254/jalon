// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { CardRow } from '@/components/ui/molecules/cards/CardRow'
import classes from '@/pages/account/security/Security.module.css'
import { isShortDate } from '@/pages/account/security/security.utils'
import type { PasskeyRowProps } from '@/pages/account/security/types'
import { formatLongDate, formatRelative } from '@/utils/date.utils'

/** Ligne d'une clé d'accès : nom, date d'ajout, dernière utilisation, et le retrait (refusé pour la dernière seconde vérification). */
export const PasskeyRow = ({
  name,
  createdAt,
  lastUsedAt,
  lastFactor,
  onRemove,
  onRename,
}: PasskeyRowProps): ReactElement => {
  const { t } = useTranslation('account')
  const added: string = t('passkeys.added', { date: formatLongDate(createdAt) })
  const usedText = (): string => {
    if (lastUsedAt === null) {
      return t('passkeys.neverUsed')
    }
    const relative: string = formatRelative(lastUsedAt)

    return isShortDate(relative)
      ? t('passkeys.usedOn', { date: relative })
      : t('passkeys.usedRelative', { when: relative })
  }
  const details: string = `${added}, ${usedText()}`

  return (
    <li>
      <CardRow
        icon="key"
        label={name}
        sublabel={lastFactor ? `${details}. ${t('passkeys.lastFactor')}` : details}
        action={
          <Box className={classes['rowActions']}>
            <DefaultButton
              size="sm"
              aria-label={t('passkeys.renameLabel', { name })}
              onClick={onRename}
            >
              {t('passkeys.rename')}
            </DefaultButton>
            <DangerButton
              size="sm"
              disabled={lastFactor}
              aria-label={t('passkeys.removeLabel', { name })}
              onClick={onRemove}
            >
              {t('passkeys.remove')}
            </DangerButton>
          </Box>
        }
      />
    </li>
  )
}
