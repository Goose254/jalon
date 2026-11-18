// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecretReveal } from '@/components/ui/molecules/security/SecretReveal'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useRolesQuery } from '@/hooks/admin/useRoles'
import { useTokenMutations } from '@/hooks/integrations/useServiceAccounts'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import { TokenForm } from '@/pages/admin/serviceAccounts/TokenForm'
import type {
  TokenDialogProps,
  TokenDraft,
  TokenMissing,
} from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import {
  EMPTY_NARROWING,
  expiryIso,
  heldKeysOf,
  narrowingBody,
} from '@/pages/admin/serviceAccounts/tokenForm.utils'
import { IntegrationError } from '@/pages/integrations/IntegrationError'
import type { CreatedApiToken } from '@/types/integrations/serviceAccounts.types'

const EMPTY_DRAFT: TokenDraft = {
  name: '',
  expiry: '90',
  customDate: '',
  narrowing: EMPTY_NARROWING,
}

/**
 * Création d'un jeton en deux étapes : le formulaire, puis la valeur complète, montrée une seule fois. La valeur
 * n'est tenue que par l'état de ce composant ; elle est effacée à la fermeture, qui n'a lieu qu'après la confirmation
 * qu'elle a été copiée. Elle n'est ni stockée, ni écrite dans l'adresse, ni journalisée.
 */
export const TokenDialog = ({
  account,
  grants,
  opened,
  onClose,
}: TokenDialogProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const { create } = useTokenMutations()
  const roles = useRolesQuery()
  const [draft, setDraft] = useState<TokenDraft>(EMPTY_DRAFT)
  const [missing, setMissing] = useState<TokenMissing>(null)
  const [secret, setSecret] = useState<string | null>(null)
  const [acknowledged, setAcknowledged] = useState<boolean>(false)

  const close = (): void => {
    setDraft(EMPTY_DRAFT)
    setMissing(null)
    setSecret(null)
    setAcknowledged(false)
    create.reset()
    onClose()
  }

  const submit = (): void => {
    if (create.isPending) {
      return
    }
    if (draft.name.trim() === '') {
      return setMissing('name')
    }
    const expiresAt: string | null = expiryIso(draft.expiry, draft.customDate)
    if (expiresAt === null) {
      return setMissing('expiry')
    }
    setMissing(null)
    create.mutate(
      {
        accountId: account.id,
        name: draft.name.trim(),
        expiresAt,
        ...narrowingBody(draft.narrowing),
      },
      {
        onSuccess: (created: CreatedApiToken): void => {
          setSecret(created.token)
          create.reset()
        },
      },
    )
  }

  if (secret !== null) {
    return (
      <ConfirmDialog
        opened={opened}
        wide
        dismissible={false}
        title={t('tokens.result.title')}
        confirmLabel={t('common.close')}
        confirmDisabled={!acknowledged}
        onConfirm={close}
        onCancel={close}
      >
        <SecretReveal
          value={secret}
          acknowledged={acknowledged}
          onAcknowledge={setAcknowledged}
          labels={{
            field: t('tokens.result.field'),
            warning: t('tokens.result.warning'),
            copy: t('secret.copy'),
            copied: t('secret.copied'),
            unavailable: t('secret.unavailable'),
            acknowledge: t('tokens.result.acknowledge'),
          }}
        />
      </ConfirmDialog>
    )
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={t('tokens.dialog.title', { name: account.name })}
      confirmLabel={t('tokens.dialog.submit')}
      loading={create.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <TokenForm
          draft={draft}
          grants={grants}
          heldKeys={heldKeysOf(grants, roles.data)}
          missing={missing}
          onChange={setDraft}
          onSubmit={submit}
        />
        {create.isError && <IntegrationError error={create.error} />}
      </Box>
    </ConfirmDialog>
  )
}
