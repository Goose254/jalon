// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import type { ActionMenuItem } from '@/components/ui/molecules/types/menu.types'
import type { VersionActionsProps } from '@/pages/projects/versions/versions.types'

/**
 * Menu d'actions d'une version selon son état : modifier et publier tant qu'elle est à venir, modifier et
 * archiver une fois publiée, supprimer toujours (le serveur refuse si des tickets la portent).
 */
export const VersionActions = ({ version, dialogs }: VersionActionsProps): ReactElement => {
  const { t } = useTranslation('releases')
  const items: ActionMenuItem[] = [
    ...(version.state === 'archived'
      ? []
      : [
          {
            key: 'edit',
            label: t('versions.actions.edit'),
            onSelect: (): void => dialogs.form.open(version),
          },
        ]),
    ...(version.state === 'unreleased'
      ? [
          {
            key: 'release',
            label: t('versions.actions.release'),
            onSelect: (): void => dialogs.release.open(version),
          },
        ]
      : []),
    ...(version.state === 'archived'
      ? []
      : [
          {
            key: 'archive',
            label: t('versions.actions.archive'),
            onSelect: (): void => dialogs.archive.open(version),
          },
        ]),
    {
      key: 'delete',
      label: t('versions.actions.delete'),
      tone: 'danger',
      onSelect: (): void => dialogs.remove.open(version),
    },
  ]

  return (
    <ActionMenu
      label={t('versions.actions.label', { name: version.name })}
      items={items}
    />
  )
}
