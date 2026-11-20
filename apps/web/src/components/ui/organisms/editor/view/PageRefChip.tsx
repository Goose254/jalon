// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import { pageRefIconPath } from '@/components/ui/organisms/editor/page/pageRefIcon'
import { resolvePageRef } from '@/components/ui/organisms/editor/page/resolvePageRef'
import type { PageRefChipProps } from '@/components/ui/organisms/types/editor.types'
import type { ResolvedPageRef } from '@/components/ui/organisms/types/pageEditor.types'
import { spacePagePath } from '@/router/constants'
import { PAGE_KEYS } from '@/services/spaces/spaceKeys'

/**
 * Référence de page affichée hors de l'éditeur de page : la même résolution que la pastille de l'éditeur. Une page
 * illisible ou inconnue devient la pastille neutre, qui ne dit rien de plus.
 */
export const PageRefChip = ({ pageId }: PageRefChipProps): ReactElement => {
  const { t } = useTranslation()
  const client: QueryClient = useQueryClient()
  const { data, isPending } = useQuery({
    queryKey: [...PAGE_KEYS.resolved(pageId), 'chip'],
    queryFn: (): Promise<ResolvedPageRef | null> => resolvePageRef(client, pageId),
  })

  if (isPending) {
    return <span data-type="pageRef">{t('ui.editor.pageRefLoading')}</span>
  }
  if (data === null || data === undefined) {
    return (
      <span
        data-type="pageRef"
        data-state="inaccessible"
      >
        {t('ui.editor.pageRefInaccessible')}
      </span>
    )
  }

  return (
    <Link
      data-type="pageRef"
      data-icon-color={data.iconColor ?? ''}
      to={spacePagePath(data.spaceKey, data.id)}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
      >
        <path d={pageRefIconPath(data)} />
      </svg>
      {data.title}
    </Link>
  )
}
