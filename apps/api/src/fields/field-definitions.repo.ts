// -- Imports internes --
import type { CustomFieldView, FieldKind } from './fields.types.js'
import type { Prisma } from '../database/generated/client.js'

/** Sélection d'un champ avec ses options ; les options sont servies dans l'ordre. */
export const FIELD_SELECT = {
  id: true,
  key: true,
  name: true,
  kind: true,
  required: true,
  position: true,
  typeIds: true,
  archived: true,
  options: {
    select: { id: true, label: true, position: true, archived: true },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
  },
} satisfies Prisma.CustomFieldSelect

type FieldRow = {
  id: string
  key: string
  name: string
  kind: FieldKind
  required: boolean
  position: number
  typeIds: string[] | null
  archived: boolean
  options: { id: string; label: string; position: number; archived: boolean }[]
}

export const toFieldView = (row: FieldRow): CustomFieldView => ({
  ...row,
  typeIds: row.typeIds ?? [],
})

export const FIELD_ORDER: Prisma.CustomFieldOrderByWithRelationInput[] = [
  { position: 'asc' },
  { createdAt: 'asc' },
]

/** Définitions d'un projet, archivées comprises, dans l'ordre ; le client peut être une transaction. */
export const loadDefinitions = async (
  client: Pick<Prisma.TransactionClient, 'customField'>,
  projectId: string,
): Promise<CustomFieldView[]> => {
  const rows = await client.customField.findMany({
    where: { projectId },
    select: FIELD_SELECT,
    orderBy: FIELD_ORDER,
  })

  return rows.map(toFieldView)
}
