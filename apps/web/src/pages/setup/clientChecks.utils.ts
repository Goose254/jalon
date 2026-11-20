// -- Imports bibliothèques --
import { SETUP_CHECK_IDS } from '@jalon/shared'
import type { SetupCheck, SetupCheckId, SetupState } from '@jalon/shared'

/** Écart d'horloge, en minutes, à partir duquel l'heure du serveur est signalée. */
export const CLOCK_WARNING_MINUTES: number = 2

const MS_PER_MINUTE: number = 60 * 1000

/** Écart entre l'heure du serveur et celle du navigateur, en minutes entières (valeur absolue). */
export const clockSkewMinutes = (serverTime: string, now: number): number =>
  Math.round(Math.abs(Date.parse(serverTime) - now) / MS_PER_MINUTE)

/**
 * Tous les diagnostics dans l'ordre d'affichage : ceux du serveur, plus les deux que seul le navigateur sait faire,
 * l'adresse du site (comparée à celle que le serveur attend) et l'horloge (comparée à celle du serveur).
 */
export const allChecks = (state: SetupState, browserOrigin: string, now: number): SetupCheck[] => {
  const server: Map<SetupCheckId, SetupCheck> = new Map(
    state.checks.map((check: SetupCheck): [SetupCheckId, SetupCheck] => [check.id, check]),
  )
  const local: Map<SetupCheckId, SetupCheck> = new Map<SetupCheckId, SetupCheck>([
    ['origin', { id: 'origin', status: browserOrigin === state.appOrigin ? 'ok' : 'failure' }],
    [
      'clock',
      {
        id: 'clock',
        status: clockSkewMinutes(state.serverTime, now) >= CLOCK_WARNING_MINUTES ? 'warning' : 'ok',
      },
    ],
  ])

  return SETUP_CHECK_IDS.map(
    (id: SetupCheckId): SetupCheck => server.get(id) ?? local.get(id) ?? { id, status: 'warning' },
  )
}

/** Vrai quand au moins un diagnostic est en échec : l'installation ne continue pas. */
export const hasFailure = (checks: readonly SetupCheck[]): boolean =>
  checks.some((check: SetupCheck): boolean => check.status === 'failure')
