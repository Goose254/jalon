// -- Imports bibliothèques --
import { useId, type ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/atoms/brand/Brand.module.css'
import { MarkShapes } from '@/components/ui/atoms/brand/MarkShapes'
import type { LogoMarkProps, LogoTone } from '@/components/ui/atoms/types/brand.types'

const TONE_CLASS: Record<LogoTone, string> = {
  color: classes['markColor'] ?? '',
  mono: classes['markMono'] ?? '',
  onDark: classes['markOnDark'] ?? '',
}

/** Marque seule : un piquet rayé planté de travers, avec un trait de sol. */
export const LogoMark = ({ size = 32, tone = 'color', className }: LogoMarkProps): ReactElement => {
  const clipId: string = useId()

  return (
    <svg
      className={[classes['mark'], TONE_CLASS[tone], className].filter(Boolean).join(' ')}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <MarkShapes clipId={clipId} />
    </svg>
  )
}
