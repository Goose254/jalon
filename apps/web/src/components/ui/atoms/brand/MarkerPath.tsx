// -- Imports bibliothèques --
import { useId, type ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/atoms/brand/Brand.module.css'
import { MarkShapes } from '@/components/ui/atoms/brand/MarkShapes'
import type {
  MarkerPathGeometry,
  MarkerPathProps,
  PlacedMarker,
} from '@/components/ui/atoms/types/brand.types'
import { buildMarkerPath } from '@/components/ui/atoms/utils/markerPath.utils'

const TONE_CLASS: Record<NonNullable<MarkerPathProps['tone']>, string> = {
  default: classes['markColor'] ?? '',
  onDark: `${classes['markOnDark'] ?? ''} ${classes['pathOnDark'] ?? ''}`,
  subtle: `${classes['markColor'] ?? ''} ${classes['pathSubtle'] ?? ''}`,
}

/** Repères le long d'un chemin pointillé, qui s'éloignent vers l'horizon. Illustration décorative. */
export const MarkerPath = ({
  width,
  height,
  scale,
  horizon = false,
  tone = 'default',
  className,
}: MarkerPathProps): ReactElement => {
  const symbolId: string = useId()
  const clipId: string = useId()
  const geometry: MarkerPathGeometry = buildMarkerPath(width, height, scale)

  return (
    <svg
      className={[classes['path'], TONE_CLASS[tone], className].filter(Boolean).join(' ')}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <symbol
          id={symbolId}
          viewBox="0 0 32 32"
        >
          <MarkShapes clipId={clipId} />
        </symbol>
      </defs>
      {horizon && (
        <path
          d={`M0 ${height * 0.4} H${width}`}
          stroke="var(--path)"
          strokeWidth={1}
          opacity={0.6}
        />
      )}
      <path
        d={geometry.path}
        fill="none"
        stroke="var(--path)"
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray="0.1 9"
      />
      {geometry.markers.map((marker: PlacedMarker): ReactElement => {
        return (
          <use
            key={`${marker.x}-${marker.y}`}
            href={`#${symbolId}`}
            x={marker.x}
            y={marker.y}
            width={marker.size}
            height={marker.size}
          />
        )
      })}
    </svg>
  )
}
