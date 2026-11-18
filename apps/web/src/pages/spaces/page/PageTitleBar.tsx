// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ActorName } from '@/components/ui/atoms/feedback/ActorName'
import { ConnectionBadge } from '@/pages/spaces/page/ConnectionBadge'
import classes from '@/pages/spaces/page/Page.module.css'
import { PageTitleEditor } from '@/pages/spaces/page/PageTitleEditor'
import { PresenceAvatars } from '@/pages/spaces/page/PresenceAvatars'
import type { PageTitleBarProps } from '@/pages/spaces/page/page.types'
import type { PageAncestor, PersonRef } from '@/types/spaces/spaces.types'
import { formatRelative } from '@/utils/date.utils'

/** Barre de titre : le chemin des ancêtres, le titre, qui a modifié la page et quand, la présence et les actions. */
export const PageTitleBar = ({
  space,
  page,
  access,
  pagePath,
  rootPath,
  users,
  status,
  readOnly,
  actions,
}: PageTitleBarProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const editor: PersonRef | null = page.lastEditor ?? page.author

  return (
    <Box
      component="header"
      className={classes['titleBar']}
    >
      <nav
        aria-label={t('page.path.label')}
        className={classes['path']}
      >
        <ol>
          <li>
            <Link to={rootPath}>{space.name}</Link>
          </li>
          {page.ancestors.map((ancestor: PageAncestor): ReactElement => (
            <li key={ancestor.id}>
              <Link to={pagePath(ancestor.id)}>{ancestor.title}</Link>
            </li>
          ))}
        </ol>
      </nav>
      <Box className={classes['titleRow']}>
        <PageTitleEditor
          pageId={page.id}
          title={page.title}
          canEdit={access.edit}
        />
        <Box className={classes['titleTools']}>
          <PresenceAvatars users={users} />
          {status !== null && (
            <ConnectionBadge
              status={status}
              readOnly={readOnly}
            />
          )}
          {actions}
        </Box>
      </Box>
      <p className={classes['meta']}>
        {editor === null ? (
          t('page.meta.unknown')
        ) : (
          <>
            {t('page.meta.editedBy')}{' '}
            <ActorName
              name={editor.displayName}
              kind={editor.kind}
            />
            {t('page.meta.editedDate', { date: formatRelative(page.updatedAt) })}
          </>
        )}
      </p>
    </Box>
  )
}
