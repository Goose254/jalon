// -- Imports bibliothèques --
import { useRef, type KeyboardEvent, type PointerEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import type { SpaceLayoutProps } from '@/pages/spaces/page/page.types'
import classes from '@/pages/spaces/shared/Spaces.module.css'
import {
  TREE_WIDTH_MAX,
  TREE_WIDTH_MIN,
  useTreePaneState,
} from '@/pages/spaces/tree/useTreePaneState'

/** Pas du redimensionnement au clavier, en pixels. */
const STEP: number = 16

/**
 * Deux panneaux qui remplissent la zone : l'arbre à gauche, la page à droite. Le panneau de l'arbre se redimensionne
 * à la souris ou aux flèches, et se replie en un liseré ; sa largeur et son repli sont gardés par personne.
 */
export const SpaceLayout = ({ inProject, tree, children }: SpaceLayoutProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const pane = useTreePaneState()
  const root = useRef<HTMLDivElement>(null)
  const dragging = useRef<boolean>(false)

  const onPointerMove = (event: PointerEvent<HTMLElement>): void => {
    if (dragging.current && root.current !== null) {
      pane.setWidth(event.clientX - root.current.getBoundingClientRect().left)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      pane.setWidth(pane.width + (event.key === 'ArrowRight' ? STEP : -STEP))
    }
  }

  return (
    <Box
      ref={root}
      className={classes['workspace']}
      data-in-project={inProject ? '' : undefined}
      data-collapsed={pane.collapsed ? '' : undefined}
      style={{ ['--jl-tree-w' as string]: `${pane.width}px` }}
    >
      {pane.collapsed ? (
        <Box className={classes['rail']}>
          <button
            type="button"
            className={classes['railButton']}
            aria-label={t('tree.expand')}
            title={t('tree.expand')}
            onClick={pane.toggle}
          >
            <Icon name="chevR" />
          </button>
        </Box>
      ) : (
        <>
          <aside
            className={classes['tree']}
            aria-label={t('tree.title')}
          >
            {tree(pane.toggle)}
          </aside>
          <Box
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label={t('tree.resize')}
            aria-valuemin={TREE_WIDTH_MIN}
            aria-valuemax={TREE_WIDTH_MAX}
            aria-valuenow={pane.width}
            className={classes['separator']}
            onPointerDown={(event: PointerEvent<HTMLElement>): void => {
              event.currentTarget.setPointerCapture(event.pointerId)
              dragging.current = true
            }}
            onPointerMove={onPointerMove}
            onPointerUp={(): void => {
              dragging.current = false
            }}
            onKeyDown={onKeyDown}
          />
        </>
      )}
      <Box className={classes['main']}>{children}</Box>
    </Box>
  )
}
