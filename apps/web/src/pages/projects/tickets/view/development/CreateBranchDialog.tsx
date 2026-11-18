// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { proposeBranchName } from '@jalon/shared'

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
import { BRANCH_NAME_MAX, REF_PATTERN, isBranchNameValid } from '@/schemas/gitlab/gitlab.schemas'
import { gitlabErrorKey, type GitlabErrorKey } from '@/services/gitlab/gitlabFailure.utils'
import type { DevelopmentLink } from '@/types/gitlab/gitlab.types'

/**
 * Création d'une branche nommée d'après le ticket. Le nom est vérifié à chaque frappe avec la règle du serveur ;
 * le départ est prérempli avec la branche par défaut du dépôt et n'est envoyé que s'il en diffère. Après la création,
 * la boîte donne le lien.
 */
export const CreateBranchDialog = ({
  context,
  links,
  onClose,
}: DevelopmentDialogProps): ReactElement => {
  const { t } = useTranslation('gitlab')
  const { project, issue } = context
  const { createBranch } = useDevelopmentMutations(project.id, issue.number)
  const [linkId, setLinkId] = useState<string>(links[0]?.id ?? '')
  const [name, setName] = useState<string>(proposeBranchName(issue.key, issue.title))
  const [edited, setEdited] = useState<string | null>(null)
  const defaultRef: string =
    links.find((link: DevelopmentLink): boolean => link.id === linkId)?.defaultBranch ?? ''
  const ref: string = edited ?? defaultRef
  const key: GitlabErrorKey | null = createBranch.isError
    ? gitlabErrorKey(createBranch.error)
    : null
  const nameValid: boolean = isBranchNameValid(name)
  const refValid: boolean = ref.trim() === '' || REF_PATTERN.test(ref.trim())
  const created = createBranch.data

  const submit = (): void => {
    if (createBranch.isPending || !nameValid || !refValid || linkId === '') {
      return
    }
    createBranch.mutate({
      linkId,
      name,
      ...(ref.trim() === '' || ref.trim() === defaultRef ? {} : { ref: ref.trim() }),
    })
  }

  const options: SelectOption[] = links.map((link: DevelopmentLink): SelectOption => ({
    value: link.id,
    label: link.repository,
  }))
  const nameError: string | undefined = !nameValid
    ? t('development.branch.nameInvalid', { max: BRANCH_NAME_MAX })
    : key === 'branch_exists'
      ? t('errors.branch_exists')
      : undefined
  const refError: string | undefined = !refValid
    ? t('development.branch.refInvalid')
    : key === 'ref_not_found'
      ? t('errors.ref_not_found')
      : undefined

  return (
    <ConfirmDialog
      opened
      wide
      title={t('development.branch.title')}
      confirmLabel={t('development.branch.confirm')}
      cancelLabel={created === undefined ? undefined : t('common.close')}
      hideConfirm={created !== undefined}
      loading={createBranch.isPending}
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
              options={options}
              value={linkId}
              onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
                setLinkId(event.currentTarget.value)
              }
            />
          )}
          <TextField
            label={t('development.branch.name')}
            hint={t('development.branch.nameHint')}
            autoComplete="off"
            mono
            data-autofocus
            value={name}
            error={nameError}
            onChange={(event: ChangeEvent<HTMLInputElement>): void => {
              setName(event.currentTarget.value)
              createBranch.reset()
            }}
          />
          <TextField
            label={t('development.branch.ref')}
            hint={t('development.branch.refHint')}
            placeholder={t('development.branch.refPlaceholder')}
            autoComplete="off"
            mono
            value={ref}
            error={refError}
            onChange={(event: ChangeEvent<HTMLInputElement>): void => {
              setEdited(event.currentTarget.value)
              createBranch.reset()
            }}
          />
          {createBranch.isError && key !== 'branch_exists' && key !== 'ref_not_found' && (
            <GitlabError error={createBranch.error} />
          )}
        </form>
      ) : (
        <InlineAlert tone="ok">
          <span className={classes['created']}>
            <span>{t('development.branch.created')}</span>
            <ExternalLink
              href={created.webUrl}
              mono
            >
              {created.name}
            </ExternalLink>
          </span>
        </InlineAlert>
      )}
    </ConfirmDialog>
  )
}
