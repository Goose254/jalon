// -- Imports bibliothèques --
import { useEffect } from 'react'

// -- Imports internes --
import { recordView } from '@/services/overview/home.service'
import type { RecentTarget } from '@/types/overview/home.types'

/** Délai en millisecondes avant de noter de nouveau la même cible : le serveur applique le même garde-fou. */
const REWRITE_MS: number = 5 * 60 * 1000

const lastSent: Map<string, number> = new Map()

/**
 * Note l'ouverture d'un ticket ou d'une page pour les « consultations récentes ». Sans cible (chargement en cours),
 * rien ne part ; une même cible n'est renvoyée qu'après `REWRITE_MS`. Un échec est sans conséquence pour l'écran.
 */
export const useRecordView = (target: RecentTarget | null): void => {
  const kind: string | undefined = target?.kind
  const id: string | undefined = target?.id

  useEffect((): void => {
    if (kind === undefined || id === undefined) {
      return
    }
    const key: string = `${kind}:${id}`
    const now: number = Date.now()
    if (now - (lastSent.get(key) ?? 0) < REWRITE_MS) {
      return
    }
    lastSent.set(key, now)
    void recordView({ kind: kind as RecentTarget['kind'], id }).catch((): void => {
      lastSent.delete(key)
    })
  }, [kind, id])
}
