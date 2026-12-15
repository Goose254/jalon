// -- Imports internes --
import type { ChangeRow, IssueFields, NewIssue, RecordedOrigin } from './issue.types.js'
import type { JsonValue } from '../audit/audit.types.js'
import { Prisma } from '../database/generated/client.js'
import type { StoredCustom } from '../fields/fields.types.js'

export const toDate = (value: string): Date => new Date(`${value}T00:00:00.000Z`)

/** Champs scalaires au format de la base : une description absente est un NULL de colonne, pas un JSON nul. */
export const toData = (
  fields: IssueFields,
  custom?: StoredCustom,
): Prisma.IssueUncheckedUpdateManyInput => ({
  ...(custom === undefined ? {} : { custom: custom as Prisma.InputJsonObject }),
  ...(fields.typeId === undefined ? {} : { typeId: fields.typeId }),
  ...(fields.title === undefined ? {} : { title: fields.title }),
  ...(fields.description === undefined
    ? {}
    : {
        description:
          fields.description === null
            ? Prisma.DbNull
            : (fields.description as Prisma.InputJsonObject),
      }),
  ...(fields.priority === undefined ? {} : { priority: fields.priority }),
  ...(fields.assigneeId === undefined ? {} : { assigneeId: fields.assigneeId }),
  ...(fields.parentId === undefined ? {} : { parentId: fields.parentId }),
  ...(fields.dueDate === undefined
    ? {}
    : { dueDate: fields.dueDate === null ? null : toDate(fields.dueDate) }),
  ...(fields.startDate === undefined
    ? {}
    : { startDate: fields.startDate === null ? null : toDate(fields.startDate) }),
  ...(fields.points === undefined ? {} : { points: fields.points }),
  ...(fields.epicColor === undefined ? {} : { epicColor: fields.epicColor }),
  ...(fields.sprintId === undefined ? {} : { sprintId: fields.sprintId }),
  ...(fields.fixVersionId === undefined ? {} : { fixVersionId: fields.fixVersionId }),
})

/**
 * Une ligne d'historique ; `actorId` est nul quand le changement vient du système (une règle d'automatisation), et
 * `origin` nomme alors la règle.
 */
export const toChangeData = (
  issueId: string,
  actorId: string | null,
  change: ChangeRow,
  origin?: RecordedOrigin,
): Prisma.IssueChangeCreateManyInput => ({
  issueId,
  actorId,
  field: change.field,
  before: change.before === null ? Prisma.DbNull : (change.before as Prisma.InputJsonValue),
  after: change.after === null ? Prisma.DbNull : (change.after as Prisma.InputJsonValue),
  ...(origin === undefined ? {} : { origin: origin as Prisma.InputJsonObject }),
})

/** La ligne d'historique de la création d'un ticket. */
export const creationRow = (
  input: Pick<NewIssue, 'title' | 'priority'>,
  type: JsonValue,
  status: JsonValue,
): ChangeRow => ({
  field: 'created',
  before: null,
  after: { title: input.title, type, status, priority: input.priority },
})

/** Relit l'origine enregistrée d'une ligne ; une valeur illisible est ignorée. */
export const readChangeOrigin = (stored: unknown): RecordedOrigin | undefined => {
  if (typeof stored !== 'object' || stored === null) {
    return undefined
  }
  if ('kind' in stored && stored.kind === 'mail') {
    return { kind: 'mail' }
  }
  if (!('rule' in stored)) {
    return undefined
  }
  const rule: unknown = stored.rule

  return typeof rule === 'object' &&
    rule !== null &&
    'id' in rule &&
    'name' in rule &&
    typeof rule.id === 'string' &&
    typeof rule.name === 'string'
    ? { kind: 'rule', rule: { id: rule.id, name: rule.name } }
    : undefined
}
