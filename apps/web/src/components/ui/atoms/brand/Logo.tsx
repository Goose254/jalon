// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/atoms/brand/Brand.module.css'
import { LogoMark } from '@/components/ui/atoms/brand/LogoMark'
import { Wordmark } from '@/components/ui/atoms/brand/Wordmark'
import type { LogoProps } from '@/components/ui/atoms/types/brand.types'
import { MOTION_CLASS } from '@/theme/motion'

/**
 * Marque et logotype côte à côte ; `plant` plante le piquet une fois à l'affichage, `lively` fait réagir le logo au
 * survol : le point du j saute et le piquet oscille, une seule fois.
 */
export const Logo = ({
  markSize = 30,
  wordSize = 26,
  tone = 'color',
  plant = false,
  lively = false,
}: LogoProps): ReactElement => {
  return (
    <span className={lively ? `${classes['lockup']} ${classes['lively']}` : classes['lockup']}>
      <LogoMark
        size={markSize}
        tone={tone}
        className={plant ? MOTION_CLASS.plant : undefined}
      />
      <Wordmark
        size={wordSize}
        tone={tone}
      />
    </span>
  )
}
