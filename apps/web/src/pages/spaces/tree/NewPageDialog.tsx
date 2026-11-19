// -- Imports bibliothèques --
import { useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useCreatePage } from '@/hooks/spaces/usePageMutations'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import classes from '@/pages/spaces/shared/Spaces.module.css'
import type { NewPageDialogProps } from '@/pages/spaces/tree/tree.types'
import type { PageView } from '@/types/spaces/spaces.types'

/** Titre maximal d'une page, le même que côté serveur. */
const TITLE_MAX: number = 200

/** Création d'une page à la racine de l'espace ou sous une page : son titre, puis elle s'ouvre. */
export const NewPageDialog = ({
  space,
  kind,
  parent,
  opened,
  onClose,
  onCreated,
}: NewPageDialogProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const create = useCreatePage(space.id)
  const [title, setTitle] = useState<string>('')
  const [invalid, setInvalid] = useState<boolean>(false)

  const close = (): void => {
    setTitle('')
    setInvalid(false)
    create.reset()
    onClose()
  }

  const submit = (): void => {
    if (create.isPending) {
      return
    }
    if (title.trim() === '') {
      setInvalid(true)

      return
    }
    create.mutate(
      { title: title.trim(), parentId: parent?.id ?? null, kind },
      {
        onSuccess: (page: PageView): void => {
          setTitle('')
          onClose()
          onCreated(page.id)
        },
      },
    )
  }

  return (
    <ConfirmDialog
      opened={opened}
      title={
        kind === 'folder'
          ? parent === null
            ? t('tree.new.folderTitleRoot')
            : t('tree.new.folderTitleChild', { title: parent.title })
          : parent === null
            ? t('tree.new.titleRoot')
            : t('tree.new.titleChild', { title: parent.title })
      }
      confirmLabel={kind === 'folder' ? t('tree.new.folderSubmit') : t('tree.new.submit')}
      loading={create.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <Box className={classes['dialogBody']}>
        <TextField
          label={kind === 'folder' ? t('tree.new.folderName') : t('tree.new.name')}
          autoComplete="off"
          autoFocus
          maxLength={TITLE_MAX}
          value={title}
          error={invalid ? t('tree.new.required') : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>): void => {
            setTitle(event.currentTarget.value)
            setInvalid(false)
          }}
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
            if (event.key === 'Enter') {
              submit()
            }
          }}
        />
        {create.isError && <SpaceError error={create.error} />}
      </Box>
    </ConfirmDialog>
  )
}
