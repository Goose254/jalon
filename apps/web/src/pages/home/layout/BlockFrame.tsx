// -- Imports bibliothèques --
import { useEffect, useRef, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { CSS as DndCss } from '@dnd-kit/utilities'
import { Box } from '@mantine/core'

// -- Imports internes --
import { IconButton } from '@/components/ui/atoms/buttons/IconButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/home/layout/HomeLayout.module.css'
import { canMove } from '@/pages/home/layout/homeLayout.utils'
import type { BlockFrameProps, FocusControl } from '@/pages/home/layout/layout.types'
import { MOTION_CLASS } from '@/theme/motion'

/**
 * Un bloc en mode « Personnaliser » : sa poignée, son nom et ses contrôles (monter, descendre, changer de colonne,
 * masquer), puis le bloc lui-même. La poignée prend le bloc à la souris ou au doigt ; au clavier, les boutons font
 * les mêmes déplacements. Après un déplacement, le focus revient au contrôle qui l'a fait, ou au cadre
 * quand ce contrôle ne s'applique plus (un bloc arrivé en tête ne monte plus).
 */
export const BlockFrame = ({
  blockKey,
  name,
  layout,
  stacked,
  focus,
  onMove,
  onOtherColumn,
  onHide,
  children,
}: BlockFrameProps): ReactElement => {
  const { t } = useTranslation('overview')
  const frame = useRef<HTMLDivElement | null>(null)
  const { setNodeRef, setActivatorNodeRef, listeners, transform, isDragging } = useDraggable({
    id: blockKey,
  })
  const drop = useDroppable({ id: blockKey })
  const labels: Record<Exclude<FocusControl, 'frame'>, string> = {
    up: t('home.customise.up', { name }),
    down: t('home.customise.down', { name }),
    other: t('home.customise.other', { name }),
  }
  const moved: boolean = focus?.key === blockKey

  useEffect((): void => {
    if (focus === null || focus.key !== blockKey || frame.current === null) {
      return
    }
    const control: HTMLButtonElement | null =
      focus.control === 'frame'
        ? null
        : frame.current.querySelector<HTMLButtonElement>(
            `button[aria-label="${CSS.escape(labels[focus.control])}"]`,
          )
    ;(control !== null && !control.disabled ? control : frame.current).focus()
    // Seule une nouvelle demande déplace le focus : les libellés suivent le nom, pas le déplacement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, blockKey])

  return (
    <Box
      ref={(node: HTMLDivElement | null): void => {
        frame.current = node
        setNodeRef(node)
        drop.setNodeRef(node)
      }}
      role="group"
      aria-label={t('home.customise.block', { name })}
      tabIndex={-1}
      data-block={blockKey}
      data-dragging={isDragging || undefined}
      data-over={(drop.isOver && !isDragging) || undefined}
      style={{ transform: DndCss.Translate.toString(transform) }}
      className={`${classes['frame']} ${moved ? MOTION_CLASS.dropIn : ''}`}
    >
      <Box className={classes['bar']}>
        {/* Poignée du pointeur seulement : le clavier passe par les boutons. */}
        <span
          ref={setActivatorNodeRef}
          className={classes['handle']}
          aria-hidden="true"
          {...listeners}
        >
          <Icon name="grip" />
        </span>
        <span className={classes['name']}>{name}</span>
        <Box className={classes['controls']}>
          <IconButton
            label={labels.up}
            disabled={!canMove(layout, blockKey, 'up', stacked)}
            onClick={(): void => onMove('up')}
          >
            <Icon name="chevU" />
          </IconButton>
          <IconButton
            label={labels.down}
            disabled={!canMove(layout, blockKey, 'down', stacked)}
            onClick={(): void => onMove('down')}
          >
            <Icon name="chevD" />
          </IconButton>
          {!stacked && (
            <IconButton
              label={labels.other}
              onClick={onOtherColumn}
            >
              <Icon name="panelRight" />
            </IconButton>
          )}
          <IconButton
            label={t('home.customise.hide', { name })}
            onClick={onHide}
          >
            <Icon name="x" />
          </IconButton>
        </Box>
      </Box>
      {children}
    </Box>
  )
}
