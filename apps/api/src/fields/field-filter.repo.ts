// -- Imports internes --
import type { CustomFilter } from './field-filter.js'
import type { Prisma } from '../database/generated/client.js'

/** Conditions Prisma d'une liste de tickets pour ces filtres : toutes doivent tenir. */
export const customWhere = (filters: readonly CustomFilter[]): Prisma.IssueWhereInput[] =>
  filters.map((filter): Prisma.IssueWhereInput => {
    const path = [filter.key]
    switch (filter.kind) {
      case 'text':
        return { custom: { path, string_contains: filter.value, mode: 'insensitive' } }
      case 'option':
        return {
          custom: filter.multiple
            ? { path, array_contains: [filter.value] }
            : { path, equals: filter.value },
        }
      default:
        return { custom: { path, equals: filter.value } }
    }
  })
