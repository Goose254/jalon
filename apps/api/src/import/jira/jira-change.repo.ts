// -- Imports internes --
import { Prisma } from '../../database/generated/client.js'

export type ChangeData = Prisma.IssueChangeCreateManyInput

const json = (value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull =>
  value === null || value === undefined ? Prisma.DbNull : (value as Prisma.InputJsonValue)

export const change = (
  issueId: string,
  actorId: string | null,
  at: Date,
  field: string,
  before: unknown,
  after: unknown,
): ChangeData => ({
  issueId,
  actorId,
  field,
  before: json(before),
  after: json(after),
  createdAt: at,
})
