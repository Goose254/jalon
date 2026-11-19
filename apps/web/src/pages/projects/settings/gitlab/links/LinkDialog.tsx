// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useConnectionChoicesQuery, useLinkMutations } from '@/hooks/gitlab/useLinks'
import { usePermissions } from '@/hooks/usePermissions'
import { GitlabError } from '@/pages/gitlab/shared/GitlabError'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import { LinkModeChoice } from '@/pages/projects/settings/gitlab/links/LinkModeChoice'
import { LinkRefusal } from '@/pages/projects/settings/gitlab/links/LinkRefusal'
import type { LinkDialogProps } from '@/pages/projects/settings/gitlab/links/links.types'
import { ROUTES } from '@/router/constants'
import { gitlabProjectSchema } from '@/schemas/gitlab/gitlab.schemas'
import { gitlabErrorKey, type GitlabErrorKey } from '@/services/gitlab/gitlabFailure.utils'
import type { GitlabConnectionChoice } from '@/types/gitlab/gitlab.types'

/** Motifs affichés sous le champ du projet GitLab plutôt que dans une alerte. */
const PROJECT_REASONS: readonly GitlabErrorKey[] = [
  'gitlab_project_not_found',
  'gitlab_link_exists',
]

/**
 * Lien d'un dépôt : la connexion, le projet GitLab par son chemin ou son identifiant, le mode de réception des
 * événements (webhook ou synchronisation manuelle) et les deux réglages de release. Sans connexion à choisir, la
 * boîte dit à qui s'adresser.
 */
export const LinkDialog = ({ projectId, opened, onClose }: LinkDialogProps): ReactElement => {
  const { t } = useTranslation('gitlab')
  const { hasInstancePermission } = usePermissions()
  const choices = useConnectionChoicesQuery(projectId, opened)
  const { create } = useLinkMutations(projectId)
  const [picked, setPicked] = useState<string>('')
  const [project, setProject] = useState<string>('')
  const [webhook, setWebhook] = useState<boolean>(true)
  const [syncIn, setSyncIn] = useState<boolean>(false)
  const [syncOut, setSyncOut] = useState<boolean>(false)
  const [missing, setMissing] = useState<'connection' | 'project' | null>(null)
  const connections: GitlabConnectionChoice[] = choices.data ?? []
  const connectionId: string = connections.length === 1 ? (connections[0]?.id ?? '') : picked
  const key: GitlabErrorKey | null = create.isError ? gitlabErrorKey(create.error) : null
  const onProject: boolean = key !== null && PROJECT_REASONS.includes(key)

  const close = (): void => {
    setPicked('')
    setProject('')
    setWebhook(true)
    setSyncIn(false)
    setSyncOut(false)
    setMissing(null)
    create.reset()
    onClose()
  }

  const submit = (withWebhook: boolean = webhook): void => {
    if (create.isPending) {
      return
    }
    if (connectionId === '') {
      return setMissing('connection')
    }
    const parsed = gitlabProjectSchema.safeParse(project)
    if (!parsed.success) {
      return setMissing('project')
    }
    setMissing(null)
    create.mutate(
      {
        connectionId,
        project: parsed.data,
        webhook: withWebhook,
        syncReleasesIn: syncIn,
        syncReleasesOut: syncOut,
      },
      { onSuccess: close },
    )
  }

  const options: SelectOption[] = [
    { value: '', label: t('links.dialog.connectionChoose') },
    ...connections.map((connection: GitlabConnectionChoice): SelectOption => ({
      value: connection.id,
      label: `${connection.name} (${connection.baseUrl})`,
    })),
  ]
  const empty: boolean = choices.data !== undefined && connections.length === 0

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={t('links.dialog.title')}
      confirmLabel={t('links.dialog.confirm')}
      hideConfirm={empty}
      cancelLabel={empty ? t('common.close') : undefined}
      loading={create.isPending}
      onConfirm={(): void => submit()}
      onCancel={close}
    >
      {empty ? (
        <EmptyState
          title={t('links.dialog.noConnection.title')}
          description={
            hasInstancePermission('instance.integrations.manage')
              ? t('links.dialog.noConnection.admin')
              : t('links.dialog.noConnection.member')
          }
          actions={
            hasInstancePermission('instance.integrations.manage') ? (
              <Link to={ROUTES.adminIntegrations}>{t('links.dialog.noConnection.open')}</Link>
            ) : undefined
          }
        />
      ) : choices.isError ? (
        <GitlabError error={choices.error} />
      ) : (
        <form
          className={classes['form']}
          noValidate
          onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
            event.preventDefault()
            submit()
          }}
        >
          <SelectField
            label={t('links.dialog.connection')}
            options={options}
            value={connectionId}
            disabled={choices.isPending}
            error={missing === 'connection' ? t('links.dialog.connectionMissing') : undefined}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              setPicked(event.currentTarget.value)
            }
          />
          <TextField
            label={t('links.dialog.project')}
            hint={t('links.dialog.projectHint')}
            placeholder={t('links.dialog.projectPlaceholder')}
            autoComplete="off"
            data-autofocus
            value={project}
            error={
              missing === 'project'
                ? t('links.dialog.projectMissing')
                : onProject && key !== null
                  ? t(`errors.${key}`)
                  : undefined
            }
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setProject(event.currentTarget.value)
            }
          />
          <LinkModeChoice
            webhook={webhook}
            onChange={setWebhook}
          />
          <SwitchField
            label={t('links.sync.in')}
            hint={t('links.dialog.syncIn')}
            checked={syncIn}
            onChange={setSyncIn}
          />
          <SwitchField
            label={t('links.sync.out')}
            hint={t('links.dialog.syncOut')}
            checked={syncOut}
            onChange={setSyncOut}
          />
          {create.isError && !onProject && (
            <LinkRefusal
              error={create.error}
              busy={create.isPending}
              onWithoutWebhook={
                webhook
                  ? (): void => {
                      setWebhook(false)
                      submit(false)
                    }
                  : undefined
              }
            />
          )}
        </form>
      )}
    </ConfirmDialog>
  )
}
