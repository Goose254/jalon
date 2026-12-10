// -- Imports bibliothèques --
import { Fragment, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { DndContext } from '@dnd-kit/core'
import { homeBlockKey, type HomeBlockRef } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/pages/home/Home.module.css'
import { BlockFrame } from '@/pages/home/layout/BlockFrame'
import { BoardColumn } from '@/pages/home/layout/BoardColumn'
import { HomeBlock } from '@/pages/home/layout/HomeBlock'
import layoutClasses from '@/pages/home/layout/HomeLayout.module.css'
import { homeDropCollision } from '@/pages/home/layout/dropTargets.utils'
import type { HomeBoardProps, MoveDirection } from '@/pages/home/layout/layout.types'
import { useHomeDnd } from '@/pages/home/layout/useHomeDnd'

/**
 * Les deux colonnes de l'accueil selon la disposition ; en mode « Personnaliser », chaque bloc a son cadre et se
 * déplace aux boutons ou au glisser-déposer.
 */
export const HomeBoard = ({ home, customise, stacked, pending }: HomeBoardProps): ReactElement => {
  const { t } = useTranslation('overview')
  const { layout, editing, nameOf } = customise
  const dnd = useHomeDnd(layout, customise)

  const grid: ReactElement = (
    <Box className={classes['grid']}>
      {layout.columns.map((column: readonly HomeBlockRef[], index: number): ReactElement => (
        <BoardColumn
          key={index}
          column={index === 0 ? 0 : 1}
          droppable={editing}
        >
          {editing && column.length === 0 && (
            <p className={layoutClasses['emptyColumn']}>{t('home.customise.emptyColumn')}</p>
          )}
          {column.map((ref: HomeBlockRef): ReactElement => {
            const key: string = homeBlockKey(ref)
            const block: ReactElement = (
              <HomeBlock
                blockRef={ref}
                home={home}
                filterName={nameOf(ref)}
                pending={pending}
              />
            )

            return editing ? (
              <BlockFrame
                key={key}
                blockKey={key}
                name={nameOf(ref)}
                layout={layout}
                stacked={stacked}
                focus={customise.focus}
                onMove={(direction: MoveDirection): void => customise.move(key, direction)}
                onOtherColumn={(): void => customise.toOtherColumn(key)}
                onHide={(): void => customise.hide(key)}
              >
                {block}
              </BlockFrame>
            ) : (
              <Fragment key={key}>{block}</Fragment>
            )
          })}
        </BoardColumn>
      ))}
    </Box>
  )

  // Hors du mode « Personnaliser », l'accueil reste tel quel, sans le contexte du glisser-déposer.
  return editing ? (
    <DndContext
      sensors={dnd.sensors}
      collisionDetection={homeDropCollision}
      accessibility={{ announcements: dnd.announcements }}
      onDragEnd={dnd.onDragEnd}
    >
      {grid}
    </DndContext>
  ) : (
    grid
  )
}
