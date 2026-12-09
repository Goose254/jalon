// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import type { ActionMenuItem } from '@/components/ui/molecules/types/menu.types'
import type { PageActionsMenuProps } from '@/pages/spaces/page/page.types'
import { pageExportUrl } from '@/services/spaces/pages.service'

/**
 * Menu d'actions de la page : restrictions, déplacement, copie, import et export Markdown, impression et archivage,
 * chacun selon les droits.
 */
export const PageActionsMenu = ({
  page,
  access,
  onRestrictions,
  onMove,
  onDuplicate,
  onArchive,
  onConvert,
  onImport,
}: PageActionsMenuProps): ReactElement => {
  const { t } = useTranslation('spaces')

  const items: ActionMenuItem[] = [
    ...(access.restrictPage
      ? [{ key: 'restrictions', label: t('page.actions.restrictions'), onSelect: onRestrictions }]
      : []),
    ...(access.edit ? [{ key: 'move', label: t('page.actions.move'), onSelect: onMove }] : []),
    ...(access.create && page.kind === 'page'
      ? [{ key: 'duplicate', label: t('page.actions.duplicate'), onSelect: onDuplicate }]
      : []),
    ...(access.edit
      ? [
          {
            key: 'convert',
            label: t(page.kind === 'folder' ? 'page.actions.toPage' : 'page.actions.toFolder'),
            onSelect: onConvert,
          },
        ]
      : []),
    ...(access.create
      ? [{ key: 'import', label: t('page.actions.importHere'), onSelect: onImport }]
      : []),
    ...(page.kind === 'folder'
      ? []
      : [
          {
            key: 'export',
            label: t('page.actions.export'),
            onSelect: (): void => window.location.assign(pageExportUrl(page.id)),
          },
          { key: 'print', label: t('page.actions.print'), onSelect: (): void => window.print() },
        ]),
    ...(access.removePage
      ? [
          {
            key: 'archive',
            label: t('page.actions.archive'),
            tone: 'danger' as const,
            onSelect: onArchive,
          },
        ]
      : []),
  ]

  return (
    <ActionMenu
      label={t('page.actions.label')}
      items={items}
    />
  )
}
