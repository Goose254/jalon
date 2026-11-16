// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import type { DrawnCheckProps } from '@/components/ui/atoms/types/feedback.types'
import { MOTION_CLASS } from '@/theme/motion'

/** Coche dans un cercle, dont le tracé se dessine une fois à l'affichage. */
export const DrawnCheck = ({ size = 22 }: DrawnCheckProps): ReactElement => {
  return (
    <svg
      className={MOTION_CLASS.draw}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx={12}
        cy={12}
        r={10}
        strokeWidth={1.8}
        opacity={0.35}
      />
      <path d="M7 12.5l3.5 3.5L17 9" />
    </svg>
  )
}
