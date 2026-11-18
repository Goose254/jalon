// -- Imports bibliothèques --
import { useMemo, useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import classes from '@/pages/spaces/shared/Spaces.module.css'
import type { MovePageDialogProps } from '@/pages/spaces/tree/tree.types'
import { ancestorIdsOf, isInside } from '@/pages/spaces/tree/tree.utils'
import type { PageNode } from '@/types/spaces/spaces.types'

const ROOT: string = 'root'

/** Titre d'une page précédé de ceux de ses ancêtres : il situe la page parmi des titres qui se répètent. */
const pathLabel = (data: MovePageDialogProps['data'], node: PageNode): string =>
  [...ancestorIdsOf(data.byId, node.id).reverse(), node.id]
    .map((id: string): string => data.byId.get(id)?.title ?? '')
    .join(' / ')

/** Boîte « Déplacer » : le nouveau parent (la racine ou toute page hors de la page et de ses descendantes) et la place. */
export const MovePageDialog = ({
  page,
  data,
  onClose,
  onMove,
  pending,
  error,
}: MovePageDialogProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const [parent, setParent] = useState<string>(ROOT)
  const [place, setPlace] = useState<'top' | 'bottom'>('bottom')

  const options: SelectOption[] = useMemo((): SelectOption[] => {
    if (page === null) {
      return []
    }
    const pages: SelectOption[] = [...data.byId.values()]
      .filter((node: PageNode): boolean => !isInside(data.byId, node.id, page.id))
      .map((node: PageNode): SelectOption => ({ value: node.id, label: pathLabel(data, node) }))
      .sort((a: SelectOption, b: SelectOption): number => a.label.localeCompare(b.label, 'fr'))

    return [{ value: ROOT, label: t('tree.move.root') }, ...pages]
  }, [data, page, t])

  const close = (): void => {
    setParent(ROOT)
    setPlace('bottom')
    onClose()
  }

  return (
    <ConfirmDialog
      opened={page !== null}
      title={t('tree.move.title', { title: page?.title ?? '' })}
      confirmLabel={t('tree.move.submit')}
      loading={pending}
      onConfirm={(): void => {
        if (page !== null) {
          onMove({
            pageId: page.id,
            parentId: parent === ROOT ? null : parent,
            placement: { at: place },
          })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['dialogBody']}>
        <SelectField
          label={t('tree.move.parent')}
          value={parent}
          options={options}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setParent(event.currentTarget.value)
          }
        />
        <SelectField
          label={t('tree.move.place')}
          value={place}
          options={[
            { value: 'top', label: t('tree.move.top') },
            { value: 'bottom', label: t('tree.move.bottom') },
          ]}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setPlace(event.currentTarget.value === 'top' ? 'top' : 'bottom')
          }
        />
        {error !== null && <SpaceError error={error} />}
      </Box>
    </ConfirmDialog>
  )
}
