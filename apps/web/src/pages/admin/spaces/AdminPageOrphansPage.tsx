// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { usePageOrphansQuery } from '@/hooks/spaces/usePageOrphans'
import classes from '@/pages/admin/shared/Admin.module.css'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { LiftOrphanDialog } from '@/pages/admin/spaces/LiftOrphanDialog'
import { OrphansTable } from '@/pages/admin/spaces/OrphansTable'
import type { PageOrphan } from '@/types/spaces/spaces.types'

/** Pages restreintes sans lecteur : leur administrateur peut lever la restriction, avec un motif journalisé. */
export const AdminPageOrphansPage = (): ReactElement => {
  const { t } = useTranslation('spaces')
  const query = usePageOrphansQuery()
  const [lifting, setLifting] = useState<PageOrphan | null>(null)

  let content: ReactElement
  if (query.isError) {
    content = (
      <AdminFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  } else if (query.data === undefined) {
    content = <TableSkeleton />
  } else {
    content = (
      <>
        <OrphansTable
          orphans={query.data}
          onLift={setLifting}
        />
        <p className={classes['foot']}>{t('admin.orphans.hint')}</p>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={t('admin.orphans.title')}
        subtitle={t('admin.orphans.subtitle')}
      />
      {content}
      <LiftOrphanDialog
        orphan={lifting}
        onClose={(): void => setLifting(null)}
      />
    </>
  )
}
