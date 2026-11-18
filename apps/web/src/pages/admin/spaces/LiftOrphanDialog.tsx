// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextAreaField } from '@/components/ui/atoms/fields/TextAreaField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useUnrestrictOrphan } from '@/hooks/spaces/usePageOrphans'
import { AccessError } from '@/pages/admin/shared/AccessError'
import { REASON_MAX, REASON_MIN } from '@/pages/admin/spaces/spaces.constants'
import type { LiftOrphanDialogProps } from '@/pages/admin/spaces/spaces.types'

/** Levée d'une restriction sans lecteur : le motif est exigé, il est journalisé avec l'action. */
export const LiftOrphanDialog = ({ orphan, onClose }: LiftOrphanDialogProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const lift = useUnrestrictOrphan()
  const [reason, setReason] = useState<string>('')
  const [short, setShort] = useState<boolean>(false)

  const close = (): void => {
    setReason('')
    setShort(false)
    lift.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={orphan !== null}
      tone="danger"
      title={t('admin.orphans.lift.title', { space: orphan?.spaceKey ?? '' })}
      confirmLabel={t('admin.orphans.lift.confirm')}
      loading={lift.isPending}
      onCancel={close}
      onConfirm={(): void => {
        if (orphan === null) {
          return
        }
        if (reason.trim().length < REASON_MIN) {
          setShort(true)

          return
        }
        lift.mutate({ pageId: orphan.pageId, reason: reason.trim() }, { onSuccess: close })
      }}
    >
      <p>{t('admin.orphans.lift.lead')}</p>
      <TextAreaField
        label={t('admin.orphans.lift.reason')}
        hint={t('admin.orphans.lift.reasonHint')}
        maxLength={REASON_MAX}
        autoFocus
        value={reason}
        error={short ? t('admin.orphans.lift.reasonShort', { min: REASON_MIN }) : undefined}
        onChange={(event: ChangeEvent<HTMLTextAreaElement>): void => {
          setReason(event.currentTarget.value)
          setShort(false)
        }}
      />
      <InlineAlert tone="warn">{t('admin.orphans.lift.audit')}</InlineAlert>
      {lift.error && (
        <AccessError
          error={lift.error}
          forbidden={t('admin.orphans.lift.forbidden')}
        />
      )}
    </ConfirmDialog>
  )
}
