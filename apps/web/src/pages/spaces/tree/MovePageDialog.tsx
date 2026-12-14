// -- Imports bibliothèques --
import { useMemo, useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useSpacesQuery } from '@/hooks/spaces/useSpaceQueries'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import classes from '@/pages/spaces/shared/Spaces.module.css'
import type { MovePageDialogProps, TreeData } from '@/pages/spaces/tree/tree.types'
import { ancestorIdsOf, isInside } from '@/pages/spaces/tree/tree.utils'
import { usePageTreeData } from '@/pages/spaces/tree/usePageTreeData'
import type { PageNode, SpaceView } from '@/types/spaces/spaces.types'
import { compareText } from '@/utils/locale.utils'

const ROOT: string = 'root'

/** Titre d'une page précédé de ceux de ses ancêtres : il situe la page parmi des titres qui se répètent. */
const pathLabel = (data: TreeData, node: PageNode): string =>
  [...ancestorIdsOf(data.byId, node.id).reverse(), node.id]
    .map((id: string): string => data.byId.get(id)?.title ?? '')
    .join(' / ')

/**
 * Boîte « Déplacer » : l'espace (quand la page peut en changer), le nouveau parent (la racine ou toute page hors de la
 * page et de ses descendantes) et la place.
 */
export const MovePageDialog = ({
  space,
  canChangeSpace,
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
  const [targetId, setTargetId] = useState<string>(space.id)
  const spaces = useSpacesQuery('active')
  const destinations: SpaceView[] = useMemo(
    (): SpaceView[] =>
      canChangeSpace
        ? (spaces.data ?? []).filter(
            (candidate: SpaceView): boolean =>
              candidate.id === space.id || candidate.permissions.includes('page.create'),
          )
        : [],
    [canChangeSpace, spaces.data, space.id],
  )
  const target: SpaceView = destinations.find((s: SpaceView): boolean => s.id === targetId) ?? space
  const crossing: boolean = target.id !== space.id
  const otherTree: TreeData = usePageTreeData(target.id)
  const shown: TreeData = crossing ? otherTree : data

  const options: SelectOption[] = useMemo((): SelectOption[] => {
    if (page === null) {
      return []
    }
    const pages: SelectOption[] = [...shown.byId.values()]
      .filter((node: PageNode): boolean => crossing || !isInside(shown.byId, node.id, page.id))
      .map((node: PageNode): SelectOption => ({ value: node.id, label: pathLabel(shown, node) }))
      .sort((a: SelectOption, b: SelectOption): number => compareText(a.label, b.label))

    return [{ value: ROOT, label: t('tree.move.root') }, ...pages]
  }, [shown, crossing, page, t])

  const close = (): void => {
    setParent(ROOT)
    setPlace('bottom')
    setTargetId(space.id)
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
            ...(crossing ? { spaceId: target.id } : {}),
            placement: { at: place },
          })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['dialogBody']}>
        {destinations.length > 1 && (
          <SelectField
            label={t('tree.move.space')}
            value={target.id}
            options={destinations.map((destination: SpaceView): SelectOption => ({
              value: destination.id,
              label: `${destination.name} (${destination.key})`,
            }))}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
              setTargetId(event.currentTarget.value)
              setParent(ROOT)
            }}
          />
        )}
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
