// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useArchivePage } from '@/hooks/spaces/usePageMutations'
import type { ArchivePageDialogProps } from '@/pages/spaces/page/page.types'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import { reasonOf } from '@/services/api/error.utils'

/**
 * Archivage d'une page : avec ou sans ses sous-pages. Une page qui a des sous-pages ne s'archive pas seule : le
 * refus l'explique et la case est cochée pour le nouvel essai. À la réussite, on revient à la racine de l'espace.
 */
export const ArchivePageDialog = ({
  page,
  rootPath,
  onClose,
}: ArchivePageDialogProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const navigate: NavigateFunction = useNavigate()
  const archive = useArchivePage()
  const [withChildren, setWithChildren] = useState<boolean>(false)

  const close = (): void => {
    archive.reset()
    setWithChildren(false)
    onClose()
  }

  return (
    <ConfirmDialog
      opened={page !== null}
      tone="danger"
      title={t('page.archive.title', { title: page?.title ?? '' })}
      confirmLabel={t('page.archive.confirm')}
      loading={archive.isPending}
      onCancel={close}
      onConfirm={(): void => {
        if (page === null) {
          return
        }
        archive.mutate(
          { pageId: page.id, withChildren },
          {
            onSuccess: (): void => {
              close()
              void navigate(rootPath)
            },
            onError: (error: Error): void => {
              if (reasonOf(error) === 'page_has_children') {
                setWithChildren(true)
              }
            },
          },
        )
      }}
    >
      <p>{t('page.archive.text')}</p>
      <CheckField
        label={t('page.archive.withChildren')}
        hint={t('page.archive.withChildrenHint')}
        checked={withChildren}
        onChange={setWithChildren}
      />
      {archive.isError && <SpaceError error={archive.error} />}
    </ConfirmDialog>
  )
}
