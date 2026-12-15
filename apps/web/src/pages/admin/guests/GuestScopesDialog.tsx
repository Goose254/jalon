// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { GuestScopeChoice, GuestScopeRefInput } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useGuestAdminMutations } from '@/hooks/guests/useGuestAdmin'
import { scopeOfValue, scopeOptions, scopeValue } from '@/pages/admin/guests/guestScope.utils'
import type { GuestScopesDialogProps } from '@/pages/admin/guests/guests.types'
import classes from '@/pages/guests/GuestShares.module.css'
import { scopeErrorKey } from '@/pages/guests/guestErrors.utils'

/**
 * Les projets et espaces d'un invité : le rattacher à un autre (il en est prévenu par courriel) ou le détacher d'un
 * projet ou d'un espace, ce qui retire d'un coup ses partages d'ici.
 */
export const GuestScopesDialog = ({
  guest,
  choices,
  onClose,
}: GuestScopesDialogProps): ReactElement => {
  const { t } = useTranslation('guests')
  const { attach, detach } = useGuestAdminMutations()
  const [scope, setScope] = useState<string>('')
  const chosen: GuestScopeRefInput | null = scopeOfValue(scope)
  const failure: Error | null = attach.error ?? detach.error
  const labels = { project: t('admin.kinds.project'), space: t('admin.kinds.space') }

  return (
    <ConfirmDialog
      opened
      wide
      hideConfirm
      title={t('admin.scopesTitle', { name: guest.displayName })}
      confirmLabel={t('admin.attach')}
      cancelLabel={t('share.close')}
      onCancel={onClose}
      onConfirm={onClose}
    >
      <Box className={classes['stack']}>
        {failure !== null && (
          <InlineAlert tone="danger">{t(`scope.errors.${scopeErrorKey(failure)}`)}</InlineAlert>
        )}
        {guest.scopes.length === 0 ? (
          <p className={classes['muted']}>{t('admin.noScopes')}</p>
        ) : (
          <ul className={classes['shares']}>
            {guest.scopes.map((item: GuestScopeChoice): ReactElement => (
              <li
                key={scopeValue(item)}
                className={classes['share']}
              >
                <span>{`${labels[item.kind]} : ${item.name}`}</span>
                <DangerButton
                  size="sm"
                  disabled={detach.isPending}
                  onClick={(): void =>
                    detach.mutate({ guestId: guest.id, scope: { kind: item.kind, id: item.id } })
                  }
                >
                  {t('admin.detach')}
                </DangerButton>
              </li>
            ))}
          </ul>
        )}
        <p className={classes['muted']}>{t('admin.detachHint')}</p>
        {guest.status !== 'deactivated' && (
          <Box className={classes['form']}>
            <SelectField
              label={t('admin.scope')}
              options={[
                { value: '', label: t('admin.chooseScope') },
                ...scopeOptions(choices, labels, guest.scopes),
              ]}
              value={scope}
              onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
                setScope(event.currentTarget.value)
              }
            />
            <Box>
              <PrimaryButton
                loading={attach.isPending}
                disabled={chosen === null}
                onClick={(): void => {
                  if (chosen !== null) {
                    attach.mutate(
                      { guestId: guest.id, scope: chosen },
                      { onSuccess: (): void => setScope('') },
                    )
                  }
                }}
              >
                {t('admin.attach')}
              </PrimaryButton>
            </Box>
          </Box>
        )}
      </Box>
    </ConfirmDialog>
  )
}
