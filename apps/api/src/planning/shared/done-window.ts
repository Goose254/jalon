// -- Imports bibliothèques --
import { DONE_WINDOW_DEFAULT_DAYS } from '@jalon/shared'

/** Les jours que la colonne terminée montre : la durée d'archivage automatique du projet, ou la valeur par défaut. */
export const doneWindowDays = (autoArchiveDays: number | null): number =>
  autoArchiveDays ?? DONE_WINDOW_DEFAULT_DAYS

/** Minuit UTC du jour qui précède `now` de `days` jours : ce qui est terminé avant est ancien. */
export const doneCutoff = (now: Date, days: number): Date =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days))

/** La date `AAAA-MM-JJ` de ce seuil, que le filtre `doneBefore` de la liste reprend. */
export const doneCutoffDate = (now: Date, days: number): string =>
  doneCutoff(now, days).toISOString().slice(0, 10)
