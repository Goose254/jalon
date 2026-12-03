// -- Imports bibliothèques --
import { useId, type ReactElement } from 'react'

// -- Imports internes --
import brand from '@/components/ui/atoms/brand/Brand.module.css'
import { MarkShapes } from '@/components/ui/atoms/brand/MarkShapes'
import classes from '@/components/ui/atoms/brand/loaders/Loaders.module.css'
import { POLE_BANDS, POLE_RUN_BANDS } from '@/components/ui/atoms/constants/brand.constants'
import type { LogoTone, MarkPartClasses } from '@/components/ui/atoms/types/brand.types'
import type { PoleLoaderProps } from '@/components/ui/atoms/types/loader.types'

const TONE_CLASS: Record<LogoTone, string> = {
  color: brand['markColor'] ?? '',
  mono: brand['markMono'] ?? '',
  onDark: brand['markOnDark'] ?? '',
}

const PARTS: MarkPartClasses = {
  body: classes['body'],
  bands: classes['bands'],
  band: classes['band'],
  ground: classes['ground'],
}

/** Piquet de la marque en mouvement : `run` pour les petites tailles, `gauge` pour une section, `plant` pour une page. Décoratif. */
export const PoleLoader = ({
  variant,
  size = 20,
  tone = 'color',
}: PoleLoaderProps): ReactElement => {
  const clipId: string = useId()

  return (
    <svg
      className={[classes['pole'], classes[variant], TONE_CLASS[tone]].join(' ')}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
      data-loader={variant}
    >
      <MarkShapes
        clipId={clipId}
        bands={variant === 'run' ? POLE_RUN_BANDS : POLE_BANDS}
        parts={PARTS}
      />
    </svg>
  )
}
