// -- Imports bibliothèques --
import { useCallback, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Modal } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import classes from '@/components/ui/organisms/overlays/Overlays.module.css'
import { isConfirmingEnter } from '@/components/ui/organisms/overlays/dialogKeys'
import type { ConfirmDialogProps } from '@/components/ui/organisms/types/overlay.types'

/**
 * Boîte de dialogue de confirmation : focus piégé, Échap et clic sur le fond annulent. Entrée dans un champ à une
 * ligne confirme quand la confirmation est possible (pas en cours, pas inactive) ; jamais dans un champ multiligne ni
 * dans un sélecteur ouvert. Le ton `danger` la déclare comme alertdialog et place le focus sur Annuler. Sur un
 * téléphone, elle devient une feuille plein écran.
 */
export const ConfirmDialog = ({
  opened,
  title,
  confirmLabel,
  onConfirm,
  onCancel,
  tone = 'default',
  cancelLabel,
  loading = false,
  hideConfirm = false,
  confirmDisabled = false,
  dismissible = true,
  wide = false,
  children,
}: ConfirmDialogProps): ReactElement => {
  const { t } = useTranslation()
  const isDanger: boolean = tone === 'danger'

  // Mantine fixe le rôle dialog ; une action destructive est annoncée comme alertdialog dès le montage.
  const markAsAlertDialog = useCallback(
    (node: HTMLDivElement | null): void => {
      if (isDanger) {
        node?.setAttribute('role', 'alertdialog')
      }
    },
    [isDanger],
  )

  const confirmOnEnter = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!hideConfirm && !loading && !confirmDisabled && isConfirmingEnter(event)) {
      event.preventDefault()
      onConfirm()
    }
  }

  return (
    <Modal.Root
      opened={opened}
      onClose={onCancel}
      closeOnEscape={dismissible}
      closeOnClickOutside={dismissible}
      centered
      transitionProps={{ duration: 0 }}
      classNames={{
        overlay: classes['overlay'],
        inner: classes['inner'],
        content: wide ? `${classes['dialog']} ${classes['dialogWide']}` : classes['dialog'],
        header: classes['dialogHeader'],
        title: classes['dialogTitle'],
        body: classes['dialogBody'],
      }}
    >
      <Modal.Overlay backgroundOpacity={1} />
      <Modal.Content ref={markAsAlertDialog}>
        <Modal.Header>
          <Modal.Title>{title}</Modal.Title>
        </Modal.Header>
        <Modal.Body onKeyDown={confirmOnEnter}>{children}</Modal.Body>
        <Box className={classes['dialogFooter']}>
          {dismissible && (
            <DefaultButton
              onClick={onCancel}
              data-autofocus={isDanger ? true : undefined}
            >
              {cancelLabel ?? t('ui.cancel')}
            </DefaultButton>
          )}
          {hideConfirm ? null : isDanger ? (
            <DangerButton
              solid
              onClick={onConfirm}
              loading={loading}
              disabled={confirmDisabled}
            >
              {confirmLabel}
            </DangerButton>
          ) : (
            <PrimaryButton
              onClick={onConfirm}
              loading={loading}
              disabled={confirmDisabled}
            >
              {confirmLabel}
            </PrimaryButton>
          )}
        </Box>
      </Modal.Content>
    </Modal.Root>
  )
}
