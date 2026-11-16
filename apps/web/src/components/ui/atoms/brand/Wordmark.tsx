// -- Imports bibliothèques --
import type { CSSProperties, ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/atoms/brand/Brand.module.css'
import {
  BRAND_NAME,
  WORDMARK_INITIAL,
  WORDMARK_REST,
} from '@/components/ui/atoms/constants/brand.constants'
import type { LogoTone, WordmarkProps } from '@/components/ui/atoms/types/brand.types'
import { toRem } from '@/theme/themeTokens'

const TONE_CLASS: Record<LogoTone, string> = {
  color: classes['wordmarkColor'] ?? '',
  mono: classes['wordmarkMono'] ?? '',
  onDark: classes['wordmarkOnDark'] ?? '',
}

/** Logotype : « jalon » en minuscules, dont le point du j est un repère vermillon incliné. */
export const Wordmark = ({ size = 26, tone = 'color', className }: WordmarkProps): ReactElement => {
  const style: CSSProperties = { fontSize: toRem(size) }

  return (
    <span
      className={[classes['wordmark'], TONE_CLASS[tone], className].filter(Boolean).join(' ')}
      style={style}
      role="img"
      aria-label={BRAND_NAME}
    >
      <span
        className={classes['initial']}
        aria-hidden="true"
      >
        {WORDMARK_INITIAL}
      </span>
      <span aria-hidden="true">{WORDMARK_REST}</span>
    </span>
  )
}
