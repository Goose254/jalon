// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ExternalLink } from '@/components/ui/atoms/links/ExternalLink'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useDevelopmentMutations } from '@/hooks/gitlab/useDevelopment'
import { GitlabError } from '@/pages/gitlab/shared/GitlabError'
import classes from '@/pages/projects/tickets/view/development/Development.module.css'
import type { DevelopmentDialogProps } from '@/pages/projects/tickets/view/development/development.types'
import { isBranchNameValid, mergeRequestTitleSchema } from '@/schemas/gitlab/gitlab.schemas'
import { gitlabErrorKey, type GitlabErrorKey } from '@/services/gitlab/gitlabFailure.utils'
import type { DevelopmentBranch, DevelopmentLink } from '@/types/gitlab/gitlab.types'

/** Longueur maximale du titre d'une demande de fusion, la même que côté serveur. */
const TITLE_MAX: number = 255

/**
 * Création d'une demande de fusion pour une branche du ticket. La source se choisit parmi les branches liées au
 * ticket pour le dépôt retenu ; la cible est préremplie avec la branche par défaut du dépôt et n'est envoyée que si
 * elle en diffère.
 */
export const CreateMergeRequestDialog = ({
  context,
  links,
  branches,
  onClose,
}: DevelopmentDialogProps): ReactElement => {
  const { t } = useTranslation('gitlab')
  const { project, issue } = context
  const { createMergeRequest } = useDevelopmentMutations(project.id, issue.number)
  const [linkId, setLinkId] = useState<string>(links[0]?.id ?? '')
  const [source, setSource] = useState<string>('')
  const [edited, setEdited] = useState<string | null>(null)
  const defaultTarget: string =
    links.find((link: DevelopmentLink): boolean => link.id === linkId)?.defaultBranch ?? ''
  const target: string = edited ?? defaultTarget
  const [title, setTitle] = useState<string>(`${issue.key} ${issue.title}`.slice(0, TITLE_MAX))
  const [missing, setMissing] = useState<'source' | 'title' | null>(null)
  const key: GitlabErrorKey | null = createMergeRequest.isError
    ? gitlabErrorKey(createMergeRequest.error)
    : null
  const sources: DevelopmentBranch[] = branches.filter(
    (branch: DevelopmentBranch): boolean => branch.linkId === linkId && !branch.deleted,
  )
  const targetValid: boolean = target.trim() === '' || isBranchNameValid(target.trim())
  const created = createMergeRequest.data

  const submit = (): void => {
    if (createMergeRequest.isPending) {
      return
    }
    if (
      source === '' ||
      !sources.some((branch: DevelopmentBranch): boolean => branch.name === source)
    ) {
      return setMissing('source')
    }
    if (!mergeRequestTitleSchema.safeParse(title).success) {
      return setMissing('title')
    }
    if (!targetValid) {
      return
    }
    setMissing(null)
    createMergeRequest.mutate({
      linkId,
      sourceBranch: source,
      title: title.trim(),
      ...(target.trim() === '' || target.trim() === defaultTarget
        ? {}
        : { targetBranch: target.trim() }),
    })
  }

  const repositoryOptions: SelectOption[] = links.map((link: DevelopmentLink): SelectOption => ({
    value: link.id,
    label: link.repository,
  }))
  const sourceOptions: SelectOption[] = [
    { value: '', label: t('development.mergeRequest.sourceChoose') },
    ...sources.map((branch: DevelopmentBranch): SelectOption => ({
      value: branch.name,
      label: branch.name,
    })),
  ]
  const sourceError: string | undefined =
    missing === 'source'
      ? t('development.mergeRequest.sourceMissing')
      : key === 'branch_missing'
        ? t('errors.branch_missing')
        : undefined

  return (
    <ConfirmDialog
      opened
      wide
      title={t('development.mergeRequest.title')}
      confirmLabel={t('development.mergeRequest.confirm')}
      cancelLabel={created === undefined ? undefined : t('common.close')}
      hideConfirm={created !== undefined}
      loading={createMergeRequest.isPending}
      onConfirm={submit}
      onCancel={onClose}
    >
      {created === undefined ? (
        <form
          className={classes['form']}
          noValidate
          onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
            event.preventDefault()
            submit()
          }}
        >
          {links.length > 1 && (
            <SelectField
              label={t('development.dialog.repository')}
              options={repositoryOptions}
              value={linkId}
              onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
                setLinkId(event.currentTarget.value)
                setSource('')
              }}
            />
          )}
          {sources.length === 0 && (
            <InlineAlert tone="info">{t('development.mergeRequest.noBranch')}</InlineAlert>
          )}
          <SelectField
            label={t('development.mergeRequest.source')}
            options={sourceOptions}
            value={source}
            error={sourceError}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
              setSource(event.currentTarget.value)
              setMissing(null)
              createMergeRequest.reset()
            }}
          />
          <TextField
            label={t('development.mergeRequest.target')}
            hint={t('development.mergeRequest.targetHint')}
            placeholder={t('development.mergeRequest.targetPlaceholder')}
            autoComplete="off"
            mono
            value={target}
            error={
              !targetValid
                ? t('development.branch.refInvalid')
                : key === 'ref_not_found'
                  ? t('errors.ref_not_found')
                  : undefined
            }
            onChange={(event: ChangeEvent<HTMLInputElement>): void => {
              setEdited(event.currentTarget.value)
              createMergeRequest.reset()
            }}
          />
          <TextField
            label={t('development.mergeRequest.titleLabel')}
            maxLength={TITLE_MAX}
            autoComplete="off"
            value={title}
            error={missing === 'title' ? t('development.mergeRequest.titleMissing') : undefined}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setTitle(event.currentTarget.value)
            }
          />
          {createMergeRequest.isError && key !== 'branch_missing' && key !== 'ref_not_found' && (
            <GitlabError error={createMergeRequest.error} />
          )}
        </form>
      ) : (
        <InlineAlert tone="ok">
          <span className={classes['created']}>
            <span>{t('development.mergeRequest.created')}</span>
            <ExternalLink href={created.webUrl}>{`!${created.iid} ${created.title}`}</ExternalLink>
          </span>
        </InlineAlert>
      )}
    </ConfirmDialog>
  )
}
