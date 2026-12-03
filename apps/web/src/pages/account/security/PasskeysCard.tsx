// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { usePasskeysQuery } from '@/hooks/account/useAccountQueries'
import { CardState } from '@/pages/account/security/CardState'
import { PasskeyAddDialog } from '@/pages/account/security/PasskeyAddDialog'
import { PasskeyRemoveDialog } from '@/pages/account/security/PasskeyRemoveDialog'
import { PasskeyRenameDialog } from '@/pages/account/security/PasskeyRenameDialog'
import { PasskeyRow } from '@/pages/account/security/PasskeyRow'
import classes from '@/pages/account/security/Security.module.css'
import { isLastPasskey } from '@/pages/account/security/security.utils'
import type { SummaryCardProps } from '@/pages/account/security/types'
import { isPasskeySupported } from '@/services/auth/webauthn.service'
import type { AccountPasskey } from '@/types/account/passkeys.types'

/** Clés d'accès : liste, ajout (l'invite du navigateur s'ouvre au clic) et retrait. */
export const PasskeysCard = ({ summary }: SummaryCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const query = usePasskeysQuery(true)
  const [adding, setAdding] = useState<boolean>(false)
  const [removing, setRemoving] = useState<AccountPasskey | null>(null)
  const [renaming, setRenaming] = useState<AccountPasskey | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const lastFactor: boolean = isLastPasskey(summary)

  return (
    <Card
      title={t('passkeys.title')}
      description={t('passkeys.description')}
      action={
        isPasskeySupported() ? (
          <DefaultButton
            size="sm"
            leftSection={<Icon name="plus" />}
            onClick={(): void => {
              setNotice(null)
              setAdding(true)
            }}
          >
            {t('passkeys.add')}
          </DefaultButton>
        ) : undefined
      }
    >
      {notice && (
        <Box className={classes['notice']}>
          <InlineAlert tone="ok">{notice}</InlineAlert>
        </Box>
      )}
      {query.isPending || query.isError ? (
        <CardState
          failed={query.isError}
          onRetry={(): void => void query.refetch()}
        />
      ) : query.data.length === 0 ? (
        <CardBody>
          <p className={classes['note']}>{t('passkeys.empty')}</p>
        </CardBody>
      ) : (
        <Box
          component="ul"
          className={classes['list']}
          aria-label={t('passkeys.list')}
        >
          {query.data.map((passkey: AccountPasskey): ReactElement => (
            <PasskeyRow
              key={passkey.id}
              name={passkey.name}
              createdAt={passkey.createdAt}
              lastUsedAt={passkey.lastUsedAt}
              lastFactor={lastFactor}
              onRemove={(): void => {
                setNotice(null)
                setRemoving(passkey)
              }}
              onRename={(): void => {
                setNotice(null)
                setRenaming(passkey)
              }}
            />
          ))}
        </Box>
      )}
      {adding && (
        <PasskeyAddDialog
          onClose={(): void => setAdding(false)}
          onDone={(): void => {
            setAdding(false)
            setNotice(t('passkeys.addDone'))
          }}
        />
      )}
      {renaming && (
        <PasskeyRenameDialog
          id={renaming.id}
          name={renaming.name}
          onClose={(): void => setRenaming(null)}
          onDone={(): void => {
            setRenaming(null)
            setNotice(t('passkeys.renameDialog.done'))
          }}
        />
      )}
      {removing && (
        <PasskeyRemoveDialog
          id={removing.id}
          name={removing.name}
          onClose={(): void => setRemoving(null)}
          onDone={(): void => {
            setRemoving(null)
            setNotice(t('passkeys.removeDialog.done'))
          }}
        />
      )}
    </Card>
  )
}
