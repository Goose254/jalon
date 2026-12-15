// -- Imports bibliothèques --
import {
  COMMENT_GUEST_VISIBILITY_FIELD,
  formatDuration,
  isEpicColor,
  TIME_ESTIMATE_FIELD,
  TIME_LOG_ACTIONS,
  TIME_LOG_FIELD,
  type TimeLogAction,
} from '@jalon/shared'
import type { TFunction } from 'i18next'

// -- Imports internes --
import { formatPoints } from '@/pages/projects/tickets/shared/points.utils'
import type { HistoryLine } from '@/pages/projects/tickets/view/view.types'
import type { FieldDefinition } from '@/types/issues/definitions.types'
import type { HistoryChange } from '@/types/issues/issues.types'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

type Loose = Record<string, unknown>

const isObject = (value: unknown): value is Loose => typeof value === 'object' && value !== null

/** Texte lisible d'une valeur d'historique : un texte, un nombre, un nom, un libellé ou une liste de ces valeurs. */
const plain = (value: unknown): string => {
  if (value === null || value === undefined) {
    return ''
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value)
  }
  if (Array.isArray(value)) {
    return value
      .map(plain)
      .filter((part: string): boolean => part !== '')
      .join(', ')
  }
  if (isObject(value)) {
    return plain(value['label'] ?? value['name'] ?? '')
  }

  return ''
}

const valueOf = (t: TFunction<'tickets'>, field: string, value: unknown): string => {
  if (field === 'priority' && typeof value === 'string') {
    return t(`priority.${value as 'low'}`)
  }
  if ((field === 'dueDate' || field === 'startDate') && typeof value === 'string') {
    return formatCalendarDate(value)
  }
  if (field === 'points' && typeof value === 'number') {
    return formatPoints(value)
  }
  if (field === TIME_ESTIMATE_FIELD && typeof value === 'number') {
    return formatDuration(value)
  }
  if (field === 'epicColor' && isEpicColor(value)) {
    return t(`ui.toneColors.${value}`, { ns: 'common' })
  }

  return plain(value)
}

const KNOWN: readonly string[] = [
  'title',
  'priority',
  'type',
  'assignee',
  'parent',
  'dueDate',
  'startDate',
  'points',
  'sprint',
  'fixVersion',
  'epicColor',
  'labels',
  'status',
  TIME_ESTIMATE_FIELD,
]

/**
 * Ligne d'historique en français : ce qui a changé, et pour un champ simple l'avant et l'après. La
 * description n'a pas de détail (« description modifiée »), les liens et les pièces jointes disent lesquels.
 */
export const describeChange = (
  t: TFunction<'tickets'>,
  change: HistoryChange,
  fields: readonly FieldDefinition[],
): HistoryLine => {
  const { field } = change
  if (field === 'created') {
    return { summary: t('history.created') }
  }
  if (field === 'description') {
    return { summary: t('history.description') }
  }
  if (field === TIME_LOG_FIELD) {
    // Ni durée ni note : le geste seul, sans auteur quand le serveur le tait.
    const action: TimeLogAction = TIME_LOG_ACTIONS.includes(change.after as TimeLogAction)
      ? (change.after as TimeLogAction)
      : 'edited'

    return change.actor === null
      ? { summary: t(`history.timeLogHidden.${action}`), system: true }
      : { summary: t(`history.timeLog.${action}`) }
  }
  if (field === COMMENT_GUEST_VISIBILITY_FIELD) {
    const after: Loose = isObject(change.after) ? change.after : {}
    const state: 'shown' | 'hidden' | 'reset' =
      after['visible'] === true ? 'shown' : after['cause'] === 'edited' ? 'reset' : 'hidden'

    return { summary: t(`history.guestVisibility.${state}`) }
  }
  if (field === 'archived') {
    const archiving: boolean = change.after === true

    return change.actor === null
      ? { summary: t('history.autoArchived'), system: true }
      : { summary: t(archiving ? 'history.archived' : 'history.restored') }
  }
  if (field === 'project') {
    const after: unknown = isObject(change.after) ? change.after['dropped'] : null
    const dropped: string = Array.isArray(after)
      ? after
          .map((value: unknown): string =>
            isObject(value) ? `${plain(value['name'])} = « ${plain(value['value'])} »` : '',
          )
          .filter((part: string): boolean => part !== '')
          .join(', ')
      : ''

    return {
      summary: t('history.fields.project'),
      detail: [
        t('history.moved', { before: plain(change.before), after: plain(change.after) }),
        dropped === '' ? '' : t('history.droppedValues', { values: dropped }),
      ]
        .filter((part: string): boolean => part !== '')
        .join(' ; '),
    }
  }
  if (field === 'link' || field === 'attachment') {
    const subject: unknown = change.after ?? change.before
    const name: string = isObject(subject) ? plain(subject['name']) : ''
    const relation: string =
      field === 'link' && isObject(subject) && typeof subject['relation'] === 'string'
        ? t(`links.relation.${subject['relation'] as 'blocks'}`)
        : ''
    const key: `history.${'linkAdded' | 'linkRemoved' | 'fileAdded' | 'fileRemoved'}` =
      field === 'link'
        ? change.after !== null
          ? 'history.linkAdded'
          : 'history.linkRemoved'
        : change.after !== null
          ? 'history.fileAdded'
          : 'history.fileRemoved'

    return { summary: t(key, { name, relation }) }
  }

  const custom: boolean = field.startsWith('custom:')
  if (!custom && !KNOWN.includes(field)) {
    return { summary: t('history.other', { field }) }
  }
  const definition: FieldDefinition | undefined = custom
    ? fields.find((candidate: FieldDefinition): boolean => candidate.key === field.slice(7))
    : undefined
  const summary: string = custom
    ? t('history.custom', { name: definition?.name ?? field.slice(7) })
    : t(`history.fields.${field as 'title'}`)
  const before: string = valueOf(t, field, change.before)
  const after: string = valueOf(t, field, change.after)

  if (before === '' && after === '') {
    return { summary }
  }
  if (before === '') {
    return { summary, detail: t('history.detail.set', { after }) }
  }
  if (after === '') {
    return { summary, detail: t('history.detail.cleared', { before }) }
  }

  return { summary, detail: t('history.detail.change', { before, after }) }
}
