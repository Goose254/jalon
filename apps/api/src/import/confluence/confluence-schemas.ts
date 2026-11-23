/*
 * Les formes de réponse de Confluence Cloud que l'import lit : seuls les champs utilisés sont déclarés et tout champ
 * inconnu est toléré. Une réponse qui s'écarte de ces formes est refusée par son chemin de champ, jamais par sa valeur.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

const id = z.string().min(1)
const optionalString = z.string().nullish()

/**
 * Un instant tel que Confluence le rend : un texte ISO sur la plupart des routes, un nombre de millisecondes sur
 * d'autres (les dossiers). Les deux se lisent ; le nombre est ramené au texte ISO.
 */
const optionalInstant = z
  .union([z.string(), z.number()])
  .nullish()
  .transform((value) =>
    typeof value === 'number'
      ? Number.isFinite(value)
        ? new Date(value).toISOString()
        : null
      : value,
  )

/** Un résultat paginé par curseur : la page de résultats et l'adresse relative de la suivante. */
export const cursorPage = <T extends z.ZodType>(item: T) =>
  z.object({
    results: z.array(item),
    _links: z.object({ next: optionalString }).nullish(),
  })

export const versionSchema = z.object({
  number: z.number().int().min(1),
  createdAt: optionalInstant,
  authorId: optionalString,
})

export const spaceSchema = z.object({
  id,
  key: z.string().min(1),
  name: z.string(),
  type: z.string(),
  status: z.string(),
  description: z.unknown().optional(),
})

/** Une page dans la liste d'un espace : de quoi bâtir l'arbre, sans le corps. */
export const pageSummarySchema = z.object({
  id,
  title: z.string(),
  parentId: optionalString,
  parentType: optionalString,
  position: z.number().nullish(),
  authorId: optionalString,
  createdAt: optionalInstant,
  version: versionSchema.nullish(),
})

/** Une page lue seule, avec son corps au format de stockage. */
export const pageSchema = pageSummarySchema.extend({
  body: z.object({ storage: z.object({ value: z.string() }).nullish() }).nullish(),
})

/** Un dossier lu seul : de quoi le placer dans l'arbre, sans le corps (un dossier n'en a pas). */
export const folderSchema = z.object({
  id,
  title: z.string(),
  status: optionalString,
  spaceId: optionalString,
  parentId: optionalString,
  parentType: optionalString,
  position: z.number().nullish(),
  authorId: optionalString,
  createdAt: optionalInstant,
})

/** Un enfant direct d'un dossier : de quoi repérer ses sous-dossiers, vides compris. */
export const childSchema = z.object({
  id,
  type: z.string(),
  status: optionalString,
})

export const attachmentSchema = z.object({
  id,
  title: z.string(),
  mediaType: optionalString,
  fileSize: z.number().nullish(),
  downloadLink: optionalString,
  createdAt: optionalInstant,
  version: versionSchema.nullish(),
})

export const labelSchema = z.object({ name: z.string().min(1) })

/** Une version d'une page, avec son corps quand la liste a été demandée avec le format de stockage. */
export const pageVersionSchema = versionSchema.extend({
  page: z
    .object({
      title: optionalString,
      body: z.object({ storage: z.object({ value: z.string() }).nullish() }).nullish(),
    })
    .nullish(),
})

export const restrictionStateSchema = z.object({ state: z.string() })

export const permissionSchema = z.object({
  operation: z.string(),
  principal: z.object({ principalType: z.string(), principalId: z.string() }),
})

/** L'utilisateur de l'API v1 : le seul point d'accès qui rend un nom d'affichage pour un identifiant de compte. */
export const userSchema = z.object({
  accountId: optionalString,
  displayName: optionalString,
  publicName: optionalString,
  accountType: optionalString,
})

export type ConfluenceSpace = z.infer<typeof spaceSchema>
export type PageSummary = z.infer<typeof pageSummarySchema>
export type ConfluencePage = z.infer<typeof pageSchema>
export type ConfluenceFolder = z.infer<typeof folderSchema>
export type FolderChild = z.infer<typeof childSchema>
export type ConfluenceAttachment = z.infer<typeof attachmentSchema>
export type ConfluenceVersion = z.infer<typeof pageVersionSchema>
export type ConfluenceUser = z.infer<typeof userSchema>
