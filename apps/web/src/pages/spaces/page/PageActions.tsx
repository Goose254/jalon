// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useDuplicatePage, usePageMutations } from '@/hooks/spaces/usePageMutations'
import { MarkdownImportDialog } from '@/pages/spaces/import/MarkdownImportDialog'
import { ArchivePageDialog } from '@/pages/spaces/page/ArchivePageDialog'
import { PageActionsMenu } from '@/pages/spaces/page/PageActionsMenu'
import type { PageActionsProps } from '@/pages/spaces/page/page.types'
import { RestrictionsDialog } from '@/pages/spaces/page/restrictions/RestrictionsDialog'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import { MovePageDialog } from '@/pages/spaces/tree/MovePageDialog'
import { RestrictionLostDialog } from '@/pages/spaces/tree/RestrictionLostDialog'
import { useMoveFlow } from '@/pages/spaces/tree/useMoveFlow'
import { usePageTreeData } from '@/pages/spaces/tree/usePageTreeData'
import type { MovePageInput, PageNode, PageView } from '@/types/spaces/spaces.types'

/**
 * Le menu d'actions d'une page ou d'un dossier et les boîtes qu'il ouvre : restrictions, déplacement (avec la
 * confirmation quand il lèverait des restrictions héritées), import de fichiers Markdown sous la page et archivage.
 */
export const PageActions = ({
  space,
  page,
  access,
  pagePath,
  rootPath,
}: PageActionsProps): ReactElement => {
  const tree = usePageTreeData(space.id)
  const flow = useMoveFlow()
  const [restrictions, setRestrictions] = useState<boolean>(false)
  const [archiving, setArchiving] = useState<boolean>(false)
  const [moving, setMoving] = useState<boolean>(false)
  const [importing, setImporting] = useState<boolean>(false)
  const { t } = useTranslation('spaces')
  const { update } = usePageMutations(page.id)
  const navigate: NavigateFunction = useNavigate()
  const duplicate = useDuplicatePage()
  const [refused, setRefused] = useState<{ title: string; error: Error } | null>(null)
  const self: PageNode | undefined = tree.byId.get(page.id)
  const request = (input: MovePageInput): void => flow.request(input, (): void => setMoving(false))

  return (
    <>
      <PageActionsMenu
        page={page}
        space={space}
        access={access}
        onRestrictions={(): void => setRestrictions(true)}
        onMove={(): void => setMoving(true)}
        onDuplicate={(): void =>
          duplicate.mutate(page.id, {
            onSuccess: (copy: PageView): void => void navigate(pagePath(copy.id)),
            onError: (error: Error): void =>
              setRefused({ title: t('page.actions.duplicateRefused'), error }),
          })
        }
        onArchive={(): void => setArchiving(true)}
        onImport={(): void => setImporting(true)}
        onConvert={(): void =>
          update.mutate(
            { kind: page.kind === 'folder' ? 'page' : 'folder' },
            {
              onError: (error: Error): void =>
                setRefused({ title: t('page.actions.convertRefused'), error }),
            },
          )
        }
      />
      <ConfirmDialog
        opened={refused !== null}
        title={refused?.title ?? ''}
        confirmLabel={t('page.actions.convertClose')}
        onConfirm={(): void => setRefused(null)}
        onCancel={(): void => setRefused(null)}
      >
        {refused !== null && <SpaceError error={refused.error} />}
      </ConfirmDialog>
      <RestrictionsDialog
        space={space}
        page={page}
        opened={restrictions}
        onClose={(): void => setRestrictions(false)}
        pagePath={pagePath}
      />
      <MarkdownImportDialog
        space={space}
        parent={{ id: page.id, title: page.title }}
        opened={importing}
        onClose={(): void => setImporting(false)}
        onOpen={(pageId: string): void => void navigate(pagePath(pageId))}
      />
      <ArchivePageDialog
        page={archiving ? page : null}
        rootPath={rootPath}
        onClose={(): void => setArchiving(false)}
      />
      <MovePageDialog
        space={space}
        canChangeSpace={access.removePage}
        page={moving && flow.lost === null && self !== undefined ? self : null}
        data={tree}
        pending={flow.pending}
        error={flow.failure}
        onClose={(): void => {
          setMoving(false)
          flow.dismiss()
        }}
        onMove={request}
      />
      <RestrictionLostDialog
        request={flow.lost?.request ?? null}
        kinds={flow.lost?.kinds ?? []}
        canRelease={space.permissions.includes('page.restrict')}
        pending={flow.pending}
        onConfirm={request}
        onCancel={flow.dismiss}
      />
    </>
  )
}
