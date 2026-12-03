// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { IconButton } from '@/components/ui/atoms/buttons/IconButton'
import { ActorName } from '@/components/ui/atoms/feedback/ActorName'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { PageIcon } from '@/components/ui/atoms/icons/PageIcon'
import { IconPicker } from '@/components/ui/molecules/pickers/IconPicker'
import type { IconChoice } from '@/components/ui/molecules/types/picker.types'
import { usePageMutations, useSetFavourite } from '@/hooks/spaces/usePageMutations'
import { useFavouritesQuery } from '@/hooks/spaces/usePageQueries'
import { ConnectionBadge } from '@/pages/spaces/page/ConnectionBadge'
import classes from '@/pages/spaces/page/Page.module.css'
import { PageTitleEditor } from '@/pages/spaces/page/PageTitleEditor'
import { PresenceAvatars } from '@/pages/spaces/page/PresenceAvatars'
import type { PageSlimBarProps } from '@/pages/spaces/page/page.types'
import { useDocsLayoutStore } from '@/store/useDocsLayoutStore'
import type { DocsLayoutState } from '@/types/shell/docsLayout.types'
import type { PageAncestor, PersonRef, ReferenceItem } from '@/types/spaces/spaces.types'
import { formatRelative } from '@/utils/date.utils'

/**
 * Barre fine d'une page ou d'un dossier ouvert, sur une seule ligne : le chemin des ancêtres, l'icône et le titre
 * modifiables en place, qui a modifié la page, puis la présence, l'état de la connexion, le favori, le panneau latéral,
 * la pleine largeur, le mode concentration et le menu d'actions. Elle remplace un grand titre de page.
 */
export const PageSlimBar = ({
  space,
  page,
  access,
  pagePath,
  rootPath,
  users,
  status,
  readOnly,
  actions,
  panelToggle,
}: PageSlimBarProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const { update } = usePageMutations(page.id)
  const favourites = useFavouritesQuery()
  const setFavourite = useSetFavourite(page.id)
  const starred: boolean = (favourites.data ?? []).some(
    (item: ReferenceItem): boolean => item.id === page.id,
  )
  const fullWidth: boolean = useDocsLayoutStore(
    (state: DocsLayoutState): boolean => state.fullWidth,
  )
  const focus: boolean = useDocsLayoutStore((state: DocsLayoutState): boolean => state.focus)
  const editor: PersonRef | null = page.lastEditor ?? page.author

  return (
    <Box
      component="header"
      className={classes['slimBar']}
    >
      <nav
        aria-label={t('page.path.label')}
        className={classes['slimPath']}
      >
        <ol>
          <li>
            <Link to={rootPath}>{space.name}</Link>
          </li>
          {page.ancestors.map((ancestor: PageAncestor): ReactElement => (
            <li key={ancestor.id}>
              <Link
                to={pagePath(ancestor.id)}
                className={classes['slimCrumb']}
              >
                <PageIcon
                  kind={ancestor.kind}
                  icon={ancestor.icon}
                  color={ancestor.iconColor}
                  className={classes['crumbIcon']}
                />
                {ancestor.title}
              </Link>
            </li>
          ))}
        </ol>
      </nav>
      <Box className={classes['slimTitle']}>
        <IconPicker
          kind={page.kind}
          value={{ icon: page.icon, color: page.iconColor }}
          label={t('page.icon.change')}
          disabled={!access.edit}
          onChange={(choice: IconChoice): void =>
            update.mutate({ icon: choice.icon, iconColor: choice.color })
          }
        />
        <PageTitleEditor
          pageId={page.id}
          title={page.title}
          canEdit={access.edit}
        />
      </Box>
      <span className={classes['slimMeta']}>
        {editor === null ? (
          t('page.meta.unknown')
        ) : (
          <>
            {t('page.meta.editedBy')}{' '}
            <ActorName
              id={editor.id}
              avatar={editor.avatar}
              name={editor.displayName}
              kind={editor.kind}
            />
            {t('page.meta.editedDate', { date: formatRelative(page.updatedAt) })}
          </>
        )}
      </span>
      <Box className={classes['slimTools']}>
        <PresenceAvatars users={users} />
        {status !== null && (
          <ConnectionBadge
            status={status}
            readOnly={readOnly}
          />
        )}
        <IconButton
          label={starred ? t('page.favourite.remove') : t('page.favourite.add')}
          pressed={starred}
          filled
          disabled={setFavourite.isPending}
          onClick={(): void => setFavourite.mutate(!starred)}
        >
          <PageIcon
            kind="page"
            icon="star"
          />
        </IconButton>
        {panelToggle}
        {page.kind === 'page' && (
          <IconButton
            label={t('page.layout.fullWidth')}
            hint={fullWidth ? t('page.layout.fullWidthOff') : t('page.layout.fullWidthOn')}
            pressed={fullWidth}
            onClick={(): void => useDocsLayoutStore.getState().toggleFullWidth()}
          >
            <Icon name="fullWidth" />
          </IconButton>
        )}
        <IconButton
          label={t('page.layout.focus')}
          hint={focus ? t('page.layout.focusLeave') : t('page.layout.focusEnter')}
          pressed={focus}
          onClick={(): void => useDocsLayoutStore.getState().setFocus(!focus)}
        >
          <Icon name="focus" />
        </IconButton>
        {actions}
      </Box>
    </Box>
  )
}
