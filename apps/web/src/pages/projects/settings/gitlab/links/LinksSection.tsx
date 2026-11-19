// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { Card } from '@/components/ui/molecules/cards/Card'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { useLinkMutations, useLinksQuery } from '@/hooks/gitlab/useLinks'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { GitlabError } from '@/pages/gitlab/shared/GitlabError'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import type { GitlabSectionProps } from '@/pages/projects/settings/gitlab/gitlab.types'
import { LinkDialog } from '@/pages/projects/settings/gitlab/links/LinkDialog'
import { LinksTable } from '@/pages/projects/settings/gitlab/links/LinksTable'
import { ReconcileNotice } from '@/pages/projects/settings/gitlab/links/ReconcileNotice'
import { RegisterNotice } from '@/pages/projects/settings/gitlab/links/RegisterNotice'
import { UnlinkDialog } from '@/pages/projects/settings/gitlab/links/UnlinkDialog'
import type { ReconcileReport } from '@/pages/projects/settings/gitlab/links/links.types'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import type { GitlabLink, LinkChange, ReconcileResult } from '@/types/gitlab/gitlab.types'

/** Dépôts GitLab liés au projet : lien, activation, resynchronisation, réglages de release et retrait. */
export const LinksSection = ({ project }: GitlabSectionProps): ReactElement => {
  const { t } = useTranslation('gitlab')
  const query = useLinksQuery(project.id)
  const { update, reconcile, register } = useLinkMutations(project.id)
  const adding = useDialogTarget<GitlabLink>()
  const removal = useDialogTarget<GitlabLink>()
  const [report, setReport] = useState<ReconcileReport | null>(null)
  const pendingRepository: string | null = reconcile.isPending
    ? (query.data?.find((link: GitlabLink): boolean => link.id === reconcile.variables)
        ?.gitlabProject.path ?? '')
    : null

  const registeringPath: string | null = register.isPending
    ? (query.data?.find((link: GitlabLink): boolean => link.id === register.variables)
        ?.gitlabProject.path ?? '')
    : null

  const resync = (link: GitlabLink): void => {
    setReport(null)
    register.reset()
    reconcile.mutate(link.id, {
      onSuccess: (result: ReconcileResult): void =>
        setReport({ repository: link.gitlabProject.path, result }),
    })
  }

  const activate = (link: GitlabLink): void => {
    setReport(null)
    reconcile.reset()
    register.mutate(link.id)
  }

  const addButton: ReactElement = (
    <PrimaryButton
      size="sm"
      leftSection={<Icon name="plus" />}
      onClick={(): void => adding.open()}
    >
      {t('links.add')}
    </PrimaryButton>
  )

  let content: ReactElement
  if (query.isError) {
    content = (
      <Box className={classes['padded']}>
        <GitlabError error={query.error} />
      </Box>
    )
  } else if (query.data === undefined) {
    content = <TableSkeleton rows={2} />
  } else if (query.data.length === 0) {
    content = (
      <EmptyState
        title={t('links.empty.title')}
        description={t('links.empty.text')}
      />
    )
  } else {
    content = (
      <LinksTable
        projectId={project.id}
        links={query.data}
        busy={update.isPending}
        onToggle={(link: GitlabLink): void =>
          update.mutate({ id: link.id, change: { enabled: !link.enabled } })
        }
        onSync={(link: GitlabLink, change: LinkChange): void =>
          update.mutate({ id: link.id, change })
        }
        onReconcile={resync}
        onRegister={activate}
        reconcilingId={reconcile.isPending ? (reconcile.variables ?? null) : null}
        onUnlink={(link: GitlabLink): void => removal.open(link)}
      />
    )
  }

  return (
    <Card
      title={t('links.title')}
      description={t('links.description')}
      action={addButton}
    >
      {(update.isError ||
        reconcile.isError ||
        !register.isIdle ||
        report !== null ||
        pendingRepository !== null) && (
        <Box className={classes['padded']}>
          {update.isError && <GitlabError error={update.error} />}
          <ReconcileNotice
            report={report}
            pending={pendingRepository}
            error={reconcile.error}
          />
          <RegisterNotice
            pending={registeringPath}
            done={register.data?.gitlabProject.path ?? null}
            error={register.error}
          />
        </Box>
      )}
      {content}
      <LinkDialog
        projectId={project.id}
        opened={adding.opened}
        onClose={adding.close}
      />
      <UnlinkDialog
        key={removal.item?.id ?? 'none'}
        projectId={project.id}
        link={removal.item}
        opened={removal.opened}
        onClose={removal.close}
      />
    </Card>
  )
}
