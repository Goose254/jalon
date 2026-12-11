// -- Imports bibliothèques --
import {
  formatDuration,
  parseDuration,
  TIME_ESTIMATE_MAX_MINUTES,
  TIME_LOG_MAX_MINUTES,
  TIME_LOG_MIN_MINUTES,
  type PermissionKey,
} from '@jalon/shared'
import type { TFunction } from 'i18next'

// -- Imports internes --
import type { IssueAccess } from '@/pages/projects/tickets/shared/shared.types'
import type {
  TimeAccess,
  TimeDraft,
  TimeDraftErrors,
  TimeProgress,
} from '@/pages/projects/tickets/view/time/time.types'
import type { TimeFigures, WorkLog, WorkLogInput } from '@/types/time/time.types'

/** Saisir demande `issue.time.log` ; l'estimation suit la modification du ticket ou `issue.time.manage`. Rien sur un ticket archivé. */
export const timeAccess = (
  permissions: readonly PermissionKey[],
  access: IssueAccess,
  archived: boolean,
): TimeAccess => ({
  log: permissions.includes('issue.time.log') && !archived,
  estimate: (access.edit || permissions.includes('issue.time.manage')) && !archived,
})

/**
 * Le reste ou le dépassement d'un temps estimé. Le dépassement prend le ton du danger, l'approche de l'estimation
 * (au moins 90 %) celui de l'alerte ; la phrase dit toujours la valeur, la teinte ne la porte jamais seule.
 */
export const timeProgress = (t: TFunction<'tickets'>, figures: TimeFigures): TimeProgress => {
  const { estimateMinutes: estimate, loggedMinutes: logged } = figures
  if (estimate === null) {
    return { tone: 'info', text: '', over: false }
  }
  if (logged > estimate) {
    return {
      tone: 'danger',
      text: t('time.over', { value: formatDuration(logged - estimate) }),
      over: true,
    }
  }

  return {
    tone: estimate > 0 && logged >= estimate * 0.9 ? 'warn' : 'info',
    text: t('time.remaining', { value: formatDuration(estimate - logged) }),
    over: false,
  }
}

/** Le brouillon d'une saisie : vide pour une nouvelle, ses valeurs pour une modification. */
export const draftOf = (today: string, entry?: WorkLog): TimeDraft =>
  entry === undefined
    ? { duration: '', workedOn: today, note: '' }
    : { duration: formatDuration(entry.minutes), workedOn: entry.workedOn, note: entry.note }

/** Valide le brouillon : la saisie à envoyer, ou les erreurs par champ. */
export const readDraft = (
  t: TFunction<'tickets'>,
  draft: TimeDraft,
  today: string,
): { input: WorkLogInput } | { errors: TimeDraftErrors } => {
  const errors: TimeDraftErrors = {}
  const minutes: number | null = parseDuration(draft.duration)
  if (minutes === null) {
    errors.duration = t('time.durationInvalid')
  } else if (minutes < TIME_LOG_MIN_MINUTES || minutes > TIME_LOG_MAX_MINUTES) {
    errors.duration = t('time.durationRange')
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.workedOn)) {
    errors.workedOn = t('time.dateInvalid')
  } else if (draft.workedOn > today) {
    errors.workedOn = t('time.dateFuture')
  }
  if (minutes === null || Object.keys(errors).length > 0) {
    return { errors }
  }

  return { input: { minutes, workedOn: draft.workedOn, note: draft.note.trim() } }
}

/** Lit l'estimation tapée : des minutes, `null` pour un champ vide, ou le message d'erreur. */
export const readEstimate = (
  t: TFunction<'tickets'>,
  text: string,
): { minutes: number | null } | { error: string } => {
  if (text.trim() === '') {
    return { minutes: null }
  }
  const minutes: number | null = parseDuration(text)
  if (minutes === null) {
    return { error: t('time.estimateInvalid') }
  }

  return minutes > TIME_ESTIMATE_MAX_MINUTES ? { error: t('time.estimateRange') } : { minutes }
}
