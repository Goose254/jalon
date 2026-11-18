// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import type { RestrictionLostDialogProps } from '@/pages/spaces/tree/tree.types'

/**
 * Un déplacement qui ferait tomber des restrictions héritées demande confirmation : seule la personne qui peut
 * poser des restrictions peut le confirmer, les autres sont renvoyées à elle.
 */
export const RestrictionLostDialog = ({
  request,
  kinds,
  canRelease,
  pending,
  onConfirm,
  onCancel,
}: RestrictionLostDialogProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const which: string = kinds
    .map((kind: string): string => (kind === 'edit' ? t('tree.lost.edit') : t('tree.lost.view')))
    .join(', ')

  return (
    <ConfirmDialog
      opened={request !== null}
      tone="danger"
      title={t('tree.lost.title')}
      confirmLabel={t('tree.lost.confirm')}
      hideConfirm={!canRelease}
      loading={pending}
      onConfirm={(): void => {
        if (request !== null) {
          onConfirm({ ...request, releaseInherited: true })
        }
      }}
      onCancel={onCancel}
    >
      <p>{which === '' ? t('tree.lost.text') : t('tree.lost.textKinds', { kinds: which })}</p>
      {!canRelease && <p>{t('tree.lost.noRight')}</p>}
    </ConfirmDialog>
  )
}
