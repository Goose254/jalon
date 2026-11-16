// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'
import { encode, type QrCodeGenerateResult } from 'uqr'

// -- Imports internes --
import classes from '@/components/ui/molecules/security/Security.module.css'
import type { QrCodeProps } from '@/components/ui/molecules/types/security.types'

/** Trace d'un module sombre : un carré d'une unité à la position donnée. */
const modulePath = (column: number, row: number): string => `M${column} ${row}h1v1h-1z`

/**
 * Code QR dessiné localement à partir d'un texte : aucun service externe ne voit la valeur. Une seule
 * forme porte tous les modules sombres, sans bordure : le cadre blanc est celui de la boîte.
 */
export const QrCode = ({ value, label }: QrCodeProps): ReactElement => {
  const qr: QrCodeGenerateResult = encode(value, { ecc: 'M', border: 0 })
  const path: string = qr.data
    .flatMap((cells: boolean[], row: number): string[] =>
      cells.flatMap((dark: boolean, column: number): string[] =>
        dark ? [modulePath(column, row)] : [],
      ),
    )
    .join('')

  return (
    <Box className={classes['qr']}>
      <svg
        className={classes['qrSvg']}
        viewBox={`0 0 ${qr.size} ${qr.size}`}
        shapeRendering="crispEdges"
        role="img"
        aria-label={label}
      >
        <path
          d={path}
          fill="currentColor"
        />
      </svg>
    </Box>
  )
}
