// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import {
  POLE_BANDS,
  POLE_POINTS,
  POLE_ROTATION,
} from '@/components/ui/atoms/constants/brand.constants'
import type { MarkShapesProps, PoleBand } from '@/components/ui/atoms/types/brand.types'

/**
 * Dessin du piquet, à placer dans un svg de grille 32 x 32. Les couleurs viennent de --mark-a, --mark-b et
 * --mark-ground ; `parts` pose des classes sur le corps, les bandes et le sol pour les animer.
 */
export const MarkShapes = ({
  clipId,
  bands = POLE_BANDS,
  parts,
}: MarkShapesProps): ReactElement => {
  return (
    <>
      <clipPath id={clipId}>
        <polygon points={POLE_POINTS} />
      </clipPath>
      {/* Le corps porte l'animation : une transformation CSS posée sur le groupe incliné remplacerait son inclinaison. */}
      <g className={parts?.body}>
        <g transform={POLE_ROTATION}>
          <g clipPath={`url(#${clipId})`}>
            <g className={parts?.bands}>
              {bands.map((band: PoleBand): ReactElement => {
                return (
                  <rect
                    key={band.y}
                    className={parts?.band}
                    x={10}
                    y={band.y}
                    width={12}
                    height={band.height}
                    fill={`var(--mark-${band.role})`}
                  />
                )
              })}
            </g>
          </g>
          <polygon
            points={POLE_POINTS}
            fill="none"
            stroke="var(--mark-stroke, none)"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
        </g>
      </g>
      <path
        className={parts?.ground}
        d="M7 31 H25"
        stroke="var(--mark-ground)"
        strokeWidth={1.8}
        strokeLinecap="round"
        fill="none"
      />
    </>
  )
}
