// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { useInboundMailMutations, useInboundMailQuery } from '@/hooks/settings/useInboundMail'
import { InboundLogCard } from '@/pages/admin/settings/InboundLogCard'
import { InboundMailSection } from '@/pages/admin/settings/InboundMailSection'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'

/** Le courriel entrant, lu à part des autres paramètres : sa section, puis le journal des messages reçus. */
export const InboundMailArea = (): ReactElement => {
  const { t } = useTranslation('settings')
  const query = useInboundMailQuery()
  const mutations = useInboundMailMutations()

  if (query.data === undefined) {
    return query.isError ? (
      <InlineAlert tone="danger">{t('page.loadFailed')}</InlineAlert>
    ) : (
      <TableSkeleton rows={3} />
    )
  }

  return (
    <>
      <InboundMailSection
        key={`mail-in-${JSON.stringify(query.data)}`}
        view={query.data}
        mutations={mutations}
      />
      <InboundLogCard />
    </>
  )
}
