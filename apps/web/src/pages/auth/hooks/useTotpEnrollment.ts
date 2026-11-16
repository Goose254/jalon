// -- Imports bibliothèques --
import { useEffect, useEffectEvent, useState } from 'react'

// -- Imports internes --
import { startTotpEnrollment } from '@/services/auth/enrollment.service'
import { classifyFailure } from '@/services/auth/failure.utils'
import type { TotpEnrollment } from '@/types/auth/enrollment.types'

/** Secret d'enrôlement en cours de chargement. */
export type TotpEnrollmentState = {
  /** Secret et adresse du code QR, une fois reçus ; gardés dans ce composant seulement */
  enrollment: TotpEnrollment | null
  /** Détermine si la demande a échoué (hors état expiré) */
  failed: boolean
  /** Relance la demande */
  retry: () => void
}

/**
 * Demande le secret de l'application d'authentification à l'affichage. Il reste dans l'état du composant :
 * ni le cache de requêtes, ni un magasin, ni le stockage du navigateur ne le conservent.
 */
export const useTotpEnrollment = (onExpired: () => void): TotpEnrollmentState => {
  const [enrollment, setEnrollment] = useState<TotpEnrollment | null>(null)
  const [failed, setFailed] = useState<boolean>(false)
  const [attempt, setAttempt] = useState<number>(0)
  const handleExpired = useEffectEvent(onExpired)

  useEffect((): (() => void) => {
    let cancelled: boolean = false
    startTotpEnrollment().then(
      (started: TotpEnrollment): void => {
        if (!cancelled) {
          setEnrollment(started)
        }
      },
      (error: unknown): void => {
        if (cancelled) {
          return
        }
        if (classifyFailure(error) === 'unauthorized') {
          handleExpired()
        } else {
          setFailed(true)
        }
      },
    )

    return (): void => {
      cancelled = true
    }
  }, [attempt])

  return {
    enrollment,
    failed,
    retry: (): void => {
      setFailed(false)
      setAttempt((count: number): number => count + 1)
    },
  }
}
