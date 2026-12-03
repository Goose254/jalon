// -- Imports bibliothèques --
import { useId, type ReactElement } from 'react'

// -- Imports internes --
import brand from '@/components/ui/atoms/brand/Brand.module.css'
import { MarkShapes } from '@/components/ui/atoms/brand/MarkShapes'
import classes from '@/components/ui/atoms/brand/loaders/Loaders.module.css'
import { PATH_STAKES, PATH_TRAIL } from '@/components/ui/atoms/constants/brand.constants'
import type { PathLoaderProps, PathStake } from '@/components/ui/atoms/types/loader.types'

/** Trois piquets plantés l'un après l'autre le long d'un chemin pointillé, pour une longue attente. Décoratif. */
export const PathLoader = ({ width = 170 }: PathLoaderProps): ReactElement => {
  const baseId: string = useId()

  return (
    <svg
      className={[classes['path'], brand['markColor']].join(' ')}
      width={width}
      height={width * 0.6}
      viewBox="0 0 86 52"
      aria-hidden="true"
      focusable="false"
      data-loader="path"
    >
      <path
        className={classes['trail']}
        d={PATH_TRAIL}
      />
      {PATH_STAKES.map((stake: PathStake, index: number): ReactElement => {
        return (
          <g
            key={stake.x}
            className={classes['stake']}
          >
            <g transform={`translate(${stake.x} ${stake.y}) scale(${stake.scale})`}>
              <MarkShapes clipId={`${baseId}-${index}`} />
            </g>
          </g>
        )
      })}
    </svg>
  )
}
