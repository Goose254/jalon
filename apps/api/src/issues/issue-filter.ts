// -- Imports bibliothèques --
import {
  ISSUE_LABELS_MAX,
  ISSUE_ARCHIVED_FILTERS,
  ISSUE_LABEL_MAX_LENGTH,
  ISSUE_PRIORITIES,
  ISSUE_STATUS_CATEGORIES,
} from '@jalon/shared'
import { z } from 'zod'

/** Tris offerts à la liste ; `number` est celui du projet, `created` le plus neutre entre projets. */
export const ISSUE_SORTS = [
  'created',
  'updated',
  'priority',
  'dueDate',
  'number',
  'rank',
  'points',
] as const

export type IssueSort = (typeof ISSUE_SORTS)[number]

export type SortOrder = 'asc' | 'desc'

/** Nombre de valeurs qu'un filtre accepte. */
const VALUES_MAX = 50

const list = <T extends z.ZodType>(item: T, max = VALUES_MAX): z.ZodArray<T> =>
  z.array(item).min(1).max(max)

/** Un texte de saisie sans octet nul : la base le refuserait. */
const text = (max: number): z.ZodString =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\0]+$/)

const label = text(ISSUE_LABEL_MAX_LENGTH)

/** Une date seule ou un instant avec son décalage. */
const instant = z.union([z.iso.datetime({ offset: true }), z.iso.date()])

/**
 * Le filtre d'une liste de tickets, sous la forme où il s'enregistre : chaque filtre multiple est un tableau.
 * `me` désigne l'appelant au moment de la lecture, `none` l'absence de valeur. Un filtre inconnu est refusé.
 */
export const issueFilterSchema = z
  .object({
    status: list(z.uuid()),
    /** Noms de statut, sans égard à la casse : joints à `status` par un OU. */
    statusName: list(text(100)),
    type: list(z.uuid()),
    priority: list(z.enum(ISSUE_PRIORITIES)),
    assignee: list(z.union([z.uuid(), z.literal('none'), z.literal('me')])),
    reporter: list(z.union([z.uuid(), z.literal('me')])),
    /** Le ticket doit porter toutes ces étiquettes. */
    label: list(label, ISSUE_LABELS_MAX),
    /** L'epic parent, ou `none` pour un ticket sans parent. */
    parent: z.union([z.uuid(), z.literal('none')]),
    category: list(z.enum(ISSUE_STATUS_CATEGORIES), ISSUE_STATUS_CATEGORIES.length),
    /** Échéance au plus égale à cette date. */
    dueBefore: z.iso.date(),
    /** Échéance au moins égale à cette date. */
    dueAfter: z.iso.date(),
    updatedAfter: instant,
    updatedBefore: instant,
    watching: z.boolean(),
    /** Un sprint du projet, ou `none` pour un ticket sans sprint. */
    sprint: list(z.union([z.uuid(), z.literal('none')])),
    /** Une version corrigée du projet, ou `none` pour un ticket sans version. */
    version: list(z.union([z.uuid(), z.literal('none')])),
    /** Vrai pour les tickets estimés, faux pour les autres. */
    hasPoints: z.boolean(),
    /** Vrai pour garder les sous-tâches dans la liste, qui les masque sinon (sauf sous un parent désigné ou par type). */
    subtasks: z.boolean(),
    /** Vrai pour les tickets qui ont des sous-tâches, faux pour ceux qui n'en ont pas. */
    hasSubtasks: z.boolean(),
    /** Les tickets archivés : `exclude` (par défaut) les masque, `only` ne garde qu'eux, `all` les mêle aux autres. */
    archived: z.enum(ISSUE_ARCHIVED_FILTERS),
    /** Un groupe du backlog : un sprint ouvert, `backlog` pour les tickets hors des sprints ouverts, ou `all` pour tous les groupes. */
    backlog: z.union([z.uuid(), z.literal('backlog'), z.literal('all')]),
    /** Terminés avant cette date (UTC) et hors du sprint actif : ce que la colonne terminée du tableau replie. */
    doneBefore: z.iso.date(),
    q: text(200),
    sort: z.enum(ISSUE_SORTS),
    order: z.enum(['asc', 'desc']),
    /** Projets d'une liste sur tous les projets lisibles. */
    project: list(z.uuid()),
    /** Valeurs des champs personnalisés, par clé de champ ; chacune est jugée contre la définition du champ. */
    cf: z.record(z.string().min(1).max(60), text(1000)),
  })
  .partial()
  .strict()

export type IssueFilter = z.infer<typeof issueFilterSchema>

/** Paramètres de la requête qui sont des listes : une valeur seule vaut une liste d'un élément. */
const LIST_PARAMS = [
  'status',
  'statusName',
  'type',
  'priority',
  'assignee',
  'reporter',
  'label',
  'category',
  'project',
  'sprint',
  'version',
]

/** Paramètres de pagination, étrangers au filtre. */
const PAGING_PARAMS = ['cursor', 'limit']

const CUSTOM_PREFIX = 'cf.'

const toList = (value: unknown): unknown => (typeof value === 'string' ? [value] : value)

/**
 * Le filtre tel que la chaîne de requête le porte : les paramètres répétés font les listes, `cf.<clé>` les champs
 * personnalisés. Les valeurs ne sont pas jugées ici ; un paramètre inconnu reste pour que le schéma le refuse.
 */
export const filterFromQuery = (query: Record<string, unknown>): Record<string, unknown> => {
  const filter: Record<string, unknown> = {}
  const custom: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(query)) {
    if (PAGING_PARAMS.includes(name)) {
      continue
    }
    if (name.startsWith(CUSTOM_PREFIX)) {
      custom[name.slice(CUSTOM_PREFIX.length)] = value
    } else if (LIST_PARAMS.includes(name)) {
      filter[name] = toList(value)
    } else if (
      name === 'watching' ||
      name === 'hasPoints' ||
      name === 'subtasks' ||
      name === 'hasSubtasks'
    ) {
      filter[name] = value === 'true' ? true : value === 'false' ? false : value
    } else {
      filter[name] = value
    }
  }
  if (Object.keys(custom).length > 0) {
    filter['cf'] = custom
  }

  return filter
}

/** Les filtres `cf` au format des paramètres de requête, que `CustomValuesService.filters` sait juger. */
export const customAsQuery = (filter: IssueFilter): Record<string, unknown> =>
  Object.fromEntries(Object.entries(filter.cf ?? {}).map(([key, value]) => [`cf.${key}`, value]))
