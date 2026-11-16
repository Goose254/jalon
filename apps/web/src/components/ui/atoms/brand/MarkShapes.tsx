// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import {
  POLE_BANDS,
  POLE_POINTS,
  POLE_ROTATION,
} from '@/components/ui/atoms/constants/brand.constants'
import type { MarkShapesProps, PoleBand } from '@/components/ui/atoms/types/brand.types'

/** Dessin du piquet, à placer dans un svg de grille 32 x 32. Les couleurs viennent de --mark-a, --mark-b et --mark-ground. */
export const MarkShapes = ({ clipId }: MarkShapesProps): ReactElement => {
  return (
    <>
      <clipPath id={clipId}>
        <polygon points={POLE_POINTS} />
      </clipPath>
      <g transform={POLE_ROTATION}>
        <g clipPath={`url(#${clipId})`}>
          {POLE_BANDS.map((band: PoleBand): ReactElement => {
            return (
              <rect
                key={band.y}
                x={10}
                y={band.y}
                width={12}
                height={band.height}
                fill={`var(--mark-${band.role})`}
              />
            )
          })}
        </g>
        <polygon
          points={POLE_POINTS}
          fill="none"
          stroke="var(--mark-stroke, none)"
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
      </g>
      <path
        d="M7 31 H25"
        stroke="var(--mark-ground)"
        strokeWidth={1.8}
        strokeLinecap="round"
        fill="none"
      />
    </>
  )
}
