// -- Imports bibliothèques --
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DEFAULT_HOME_LAYOUT,
  homeBlockKey,
  type HomeBlockRef,
  type HomeLayout,
} from '@jalon/shared'

// -- Imports internes --
import { useSaveHomeLayout } from '@/hooks/overview/useHomeQueries'
import { HOME_BLOCKS } from '@/pages/home/layout/homeBlocks.constants'
import {
  addBlock,
  hideBlock,
  isDefaultLayout,
  moveBlock,
  moveToOtherColumn,
  normaliseLayout,
  placeBlock,
  positionOf,
} from '@/pages/home/layout/homeLayout.utils'
import type {
  BlockPosition,
  FocusControl,
  FocusRequest,
  HomeCustomise,
  MoveDirection,
} from '@/pages/home/layout/layout.types'

/**
 * Le mode « Personnaliser » : la disposition servie est copiée dans un brouillon, que chaque action remplace et que
 * « Terminer » enregistre d'un coup. Chaque déplacement est annoncé et rend le focus au contrôle qui l'a fait (ou au
 * bloc quand ce contrôle ne s'applique plus). `servedName` nomme les blocs intégrés et les filtres déjà servis.
 */
export const useHomeCustomise = (
  served: HomeLayout,
  stacked: boolean,
  servedName: (ref: HomeBlockRef) => string,
): HomeCustomise => {
  const { t } = useTranslation('overview')
  const mutation = useSaveHomeLayout()
  const [draft, setDraft] = useState<HomeLayout | null>(null)
  const [focus, setFocus] = useState<FocusRequest | null>(null)
  const [announcement, setAnnouncement] = useState<string>('')
  const [added, setAdded] = useState<ReadonlyMap<string, string>>(new Map())
  const known = Object.keys(HOME_BLOCKS) as (keyof typeof HOME_BLOCKS)[]

  const nameOf = (ref: HomeBlockRef): string =>
    (ref.type === 'filter' ? added.get(ref.filterId) : undefined) ?? servedName(ref)

  const refOf = (layout: HomeLayout, key: string): HomeBlockRef | undefined =>
    layout.columns.flat().find((ref: HomeBlockRef): boolean => homeBlockKey(ref) === key)

  /** Rang du bloc tel qu'on le voit : dans sa colonne, ou dans la colonne unique. */
  const placeText = (layout: HomeLayout, key: string): string => {
    const at: BlockPosition | null = positionOf(layout, key)
    if (at === null) {
      return ''
    }
    if (stacked) {
      const offset: number = at.column === 0 ? 0 : layout.columns[0].length

      return t('home.customise.placeStacked', {
        position: offset + at.index + 1,
        count: layout.columns[0].length + layout.columns[1].length,
      })
    }

    return t('home.customise.place', {
      column: at.column + 1,
      position: at.index + 1,
      count: at.count,
    })
  }

  const apply = (next: HomeLayout, key: string, control: FocusControl): void => {
    const ref: HomeBlockRef | undefined = refOf(next, key)
    setDraft(next)
    setFocus({ key, control, nonce: Date.now() })
    if (ref !== undefined) {
      setAnnouncement(t('home.customise.moved', { name: nameOf(ref), place: placeText(next, key) }))
    }
  }

  const edit = (change: (layout: HomeLayout) => HomeLayout): HomeLayout | null => {
    if (draft === null) {
      return null
    }
    const next: HomeLayout = change(draft)

    return next === draft ? null : next
  }

  return {
    editing: draft !== null,
    layout: normaliseLayout(draft ?? served, known),
    saving: mutation.isPending,
    failed: mutation.isError,
    announcement,
    focus,
    nameOf,
    start: (): void => {
      mutation.reset()
      setAnnouncement('')
      setDraft(normaliseLayout(served, known))
    },
    cancel: (): void => {
      mutation.reset()
      setDraft(null)
      setAnnouncement(t('home.customise.cancelled'))
    },
    save: (): void => {
      if (draft === null) {
        return
      }
      mutation.mutate(isDefaultLayout(draft) ? null : draft, {
        onSuccess: (): void => {
          setDraft(null)
          setAnnouncement(t('home.customise.saved'))
        },
      })
    },
    reset: (): void => {
      setDraft(DEFAULT_HOME_LAYOUT)
      setAnnouncement(t('home.customise.resetDone'))
    },
    move: (key: string, direction: MoveDirection): void => {
      const next: HomeLayout | null = edit((layout: HomeLayout): HomeLayout =>
        moveBlock(layout, key, direction, stacked),
      )
      if (next !== null) {
        apply(next, key, direction)
      }
    },
    toOtherColumn: (key: string): void => {
      const next: HomeLayout | null = edit((layout: HomeLayout): HomeLayout =>
        moveToOtherColumn(layout, key),
      )
      if (next !== null) {
        apply(next, key, 'other')
      }
    },
    place: (key: string, column: 0 | 1, index: number): void => {
      const next: HomeLayout | null = edit((layout: HomeLayout): HomeLayout =>
        placeBlock(layout, key, column, index),
      )
      if (next !== null) {
        apply(next, key, 'frame')
      }
    },
    hide: (key: string): void => {
      const ref: HomeBlockRef | undefined = draft === null ? undefined : refOf(draft, key)
      const at: BlockPosition | null = draft === null ? null : positionOf(draft, key)
      const next: HomeLayout | null = edit((layout: HomeLayout): HomeLayout =>
        hideBlock(layout, key),
      )
      if (next === null || ref === undefined || at === null) {
        return
      }
      // Le focus passe au bloc qui prend la place, ou au précédent quand le bloc masqué était le dernier.
      const column: readonly HomeBlockRef[] = next.columns[at.column]
      const neighbour: HomeBlockRef | undefined = column[at.index] ?? column[at.index - 1]
      setDraft(next)
      setFocus(
        neighbour === undefined
          ? null
          : { key: homeBlockKey(neighbour), control: 'frame', nonce: Date.now() },
      )
      setAnnouncement(t('home.customise.hidden', { name: nameOf(ref) }))
    },
    add: (ref: HomeBlockRef, name: string): void => {
      const next: HomeLayout | null = edit((layout: HomeLayout): HomeLayout =>
        addBlock(layout, ref),
      )
      if (next !== null) {
        if (ref.type === 'filter') {
          setAdded(new Map([...added, [ref.filterId, name]]))
        }
        apply(next, homeBlockKey(ref), 'frame')
        setAnnouncement(
          t('home.customise.added', {
            name,
            place: placeText(next, homeBlockKey(ref)),
          }),
        )
      }
    },
  }
}
