// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { useSavedFilterMutations } from '@/hooks/filters/useSavedFilters'
import classes from '@/pages/projects/tickets/filters/Filters.module.css'
import type {
  SavedFilterRowMode,
  SavedFilterRowProps,
} from '@/pages/projects/tickets/filters/filters.types'
import { SavedFilterError } from '@/pages/projects/tickets/filters/saved/SavedFilterError'
import { canChange, queryToSave } from '@/pages/projects/tickets/filters/saved/savedFilters.utils'
import { FILTER_NAME_MAX, filterNameSchema } from '@/schemas/filters/filters.schemas'

/**
 * Un filtre enregistré dans la boîte de gestion : son nom, qui le voit, et pour qui peut le changer le
 * renommage, la mise à jour avec les filtres affichés et la suppression, celle-ci après une confirmation.
 */
export const SavedFilterRow = ({ filter, scope }: SavedFilterRowProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { update, remove } = useSavedFilterMutations()
  const [mode, setMode] = useState<SavedFilterRowMode>('idle')
  const [name, setName] = useState<string>(filter.name)
  const [notice, setNotice] = useState<string | null>(null)
  const changeable: boolean = canChange(filter, scope.canShare)
  const failure: Error | null = update.error ?? remove.error
  const busy: boolean = update.isPending || remove.isPending

  const meta: string = filter.shared
    ? filter.mine
      ? t('list.saved.manageDialog.ownShared')
      : t('list.saved.manageDialog.sharedBy', { owner: filter.owner.displayName })
    : t('list.saved.manageDialog.private')

  const rename = (): void => {
    const parsed = filterNameSchema.safeParse(name)
    if (!parsed.success || busy) {
      return
    }
    update.mutate(
      { id: filter.id, change: { name: parsed.data } },
      {
        onSuccess: (): void => {
          setMode('idle')
          setNotice(t('list.saved.manageDialog.renamed'))
        },
      },
    )
  }

  const refresh = (): void => {
    setNotice(null)
    update.mutate(
      { id: filter.id, change: { query: queryToSave(scope.filters.filters, scope.projectId) } },
      { onSuccess: (): void => setNotice(t('list.saved.manageDialog.updated')) },
    )
  }

  return (
    <li className={classes['savedRow']}>
      <Box>
        <strong className={classes['savedName']}>{filter.name}</strong>
        <span className={classes['savedMeta']}>{meta}</span>
      </Box>
      {mode === 'rename' && (
        <form
          noValidate
          className={classes['savedActions']}
          onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
            event.preventDefault()
            rename()
          }}
        >
          <TextField
            size="sm"
            aria-label={t('list.saved.manageDialog.renameField')}
            maxLength={FILTER_NAME_MAX}
            autoFocus
            value={name}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setName(event.currentTarget.value)
            }
          />
          <PrimaryButton
            type="submit"
            size="sm"
            loading={update.isPending}
          >
            {t('list.saved.manageDialog.renameSave')}
          </PrimaryButton>
          <DefaultButton
            size="sm"
            onClick={(): void => {
              setName(filter.name)
              setMode('idle')
            }}
          >
            {t('list.saved.manageDialog.cancel')}
          </DefaultButton>
        </form>
      )}
      {mode === 'delete' && (
        <Box className={classes['savedActions']}>
          <span role="alert">{t('list.saved.manageDialog.deleteAsk', { name: filter.name })}</span>
          <DangerButton
            size="sm"
            solid
            loading={remove.isPending}
            onClick={(): void => remove.mutate(filter.id)}
          >
            {t('list.saved.manageDialog.deleteConfirm')}
          </DangerButton>
          <DefaultButton
            size="sm"
            onClick={(): void => setMode('idle')}
          >
            {t('list.saved.manageDialog.cancel')}
          </DefaultButton>
        </Box>
      )}
      {mode === 'idle' && changeable && (
        <Box className={classes['savedActions']}>
          <DefaultButton
            size="sm"
            aria-label={t('list.saved.manageDialog.renameLabel', { name: filter.name })}
            onClick={(): void => {
              setNotice(null)
              setMode('rename')
            }}
          >
            {t('list.saved.manageDialog.rename')}
          </DefaultButton>
          <DefaultButton
            size="sm"
            loading={update.isPending}
            aria-label={t('list.saved.manageDialog.updateLabel', { name: filter.name })}
            onClick={refresh}
          >
            {t('list.saved.manageDialog.update')}
          </DefaultButton>
          <DangerButton
            size="sm"
            aria-label={t('list.saved.manageDialog.deleteLabel', { name: filter.name })}
            onClick={(): void => {
              setNotice(null)
              setMode('delete')
            }}
          >
            {t('list.saved.manageDialog.delete')}
          </DangerButton>
        </Box>
      )}
      {notice !== null && (
        <p
          className={classes['savedNotice']}
          role="status"
        >
          {notice}
        </p>
      )}
      {failure !== null && <SavedFilterError error={failure} />}
    </li>
  )
}
