/*
 * Vocabulaire de l'accès invité : niveaux d'un partage, bornes, et les vues que l'API sert aux invités et aux membres.
 * Un invité est un compte nommé qui ne lit que ce qu'on lui partage, élément par élément ; il n'est jamais membre.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

import type { IssuePriority, IssueStatusCategory } from './issues.js'
import { languageSchema } from './language.js'
import type { Language } from './language.js'
import { hasControlCharacters } from './text.js'

/** Niveaux d'un partage : la lecture, ou la lecture et le commentaire (un ticket seulement). */
export const GUEST_SHARE_LEVELS = ['read', 'comment'] as const

export type GuestShareLevel = (typeof GUEST_SHARE_LEVELS)[number]

/** Invités au plus par projet ou par espace. */
export const GUESTS_PER_SCOPE_MAX = 50

/** Partages au plus par invité, toutes portées confondues. */
export const SHARES_PER_GUEST_MAX = 200

/** Longueur maximale du texte d'un commentaire d'invité, en caractères. */
export const GUEST_COMMENT_MAX_CHARS = 5000

/** Commentaires au plus qu'un invité écrit par heure. */
export const GUEST_COMMENTS_PER_HOUR = 30

/** Éléments au plus dans la liste « Partagé avec vous ». */
export const GUEST_ITEMS_MAX = 200

/** Commentaires au plus servis à un invité sur un ticket. */
export const GUEST_COMMENTS_MAX = 200

/** Champ d'historique d'un ticket : un commentaire rendu visible des invités ou redevenu interne. */
export const COMMENT_GUEST_VISIBILITY_FIELD = 'commentGuestVisibility'

/** Échéance la plus lointaine d'un partage, en jours. */
export const GUEST_SHARE_MAX_DAYS = 366

// -- Formes des écritures --

/** Une portée d'invités désignée par l'administration : un projet ou un espace autonome. */
export const guestScopeRefSchema = z.strictObject({
  kind: z.enum(['project', 'space']),
  id: z.uuid(),
})

export type GuestScopeRefInput = z.infer<typeof guestScopeRefSchema>

/** Nombre de portées qu'une invitation peut rattacher d'un coup. */
export const GUEST_INVITE_SCOPES_MAX = 20

/** Invitation d'un invité par l'administration de l'instance : son nom, son adresse et ses portées. */
export const guestInviteSchema = z.strictObject({
  displayName: z.string().trim().min(1).max(100),
  email: z.email().max(254),
  scopes: z.array(guestScopeRefSchema).max(GUEST_INVITE_SCOPES_MAX).default([]),
})

export type GuestInviteInput = z.infer<typeof guestInviteSchema>

/** Un partage : l'invité, le niveau, et une échéance facultative (date ISO). */
export const guestShareSchema = z.strictObject({
  guestId: z.uuid(),
  level: z.enum(GUEST_SHARE_LEVELS),
  expiresAt: z.iso.datetime({ offset: true }).nullable().optional(),
})

export type GuestShareInput = z.infer<typeof guestShareSchema>

export const guestSwitchSchema = z.strictObject({ enabled: z.boolean() })

export type GuestSwitchInput = z.infer<typeof guestSwitchSchema>

export const guestVisibilitySchema = z.strictObject({ visible: z.boolean() })

export const guestPreferencesSchema = z
  .strictObject({ language: languageSchema.optional(), emails: z.boolean().optional() })
  .refine((value) => value.language !== undefined || value.emails !== undefined)

export type GuestPreferencesInput = z.infer<typeof guestPreferencesSchema>

/** Commentaire d'invité : du texte seul, sans caractère de contrôle hors fins de ligne, rangé en paragraphes. */
export const guestCommentSchema = z.strictObject({
  text: z
    .string()
    .max(GUEST_COMMENT_MAX_CHARS)
    .refine((value) => value.trim() !== '')
    .refine((value) => !hasControlCharacters(value)),
})

// -- Vues servies à l'invité --

/** Le compte de l'invité, tel qu'il le voit. */
export type GuestMeView = {
  kind: 'guest'
  displayName: string
  email: string
  language: Language
  emails: boolean
}

/** Un élément partagé : un ticket ou une page, nommé par son titre et sa portée. */
export type GuestItemView = {
  shareId: string
  kind: 'ticket' | 'page'
  /** Clé du ticket (`PROJ-12`) ; `null` pour une page. */
  key: string | null
  title: string
  /** Nom du projet ou de l'espace, rien d'autre. */
  scopeName: string
  level: GuestShareLevel
  updatedAt: string
}

/** Nœud d'un document rendu pour un invité : la forme d'un document riche, sans référence interne. */
export type GuestDocument = { type: 'doc'; content: unknown[] }

export type GuestTicketView = {
  shareId: string
  level: GuestShareLevel
  key: string
  title: string
  description: GuestDocument | null
  typeName: string
  statusName: string
  statusCategory: IssueStatusCategory
  priority: IssuePriority
  dueDate: string | null
  createdAt: string
  updatedAt: string
  projectName: string
  /** Nom d'affichage seul : ni identifiant, ni adresse, ni avatar. */
  assigneeName: string | null
}

export type GuestCommentView = {
  id: string
  authorName: string | null
  /** `guest` : écrit par un invité ; `team` : écrit par l'équipe et rendu visible aux invités. */
  from: 'guest' | 'team'
  /** Vrai quand l'invité lui-même en est l'auteur. */
  own: boolean
  body: GuestDocument
  createdAt: string
}

export type GuestPageView = {
  shareId: string
  title: string
  content: GuestDocument
  updatedAt: string
  spaceName: string
}

// -- Vues servies aux membres --

/** Un partage tel que le voit qui gère les invités. */
export type GuestShareView = {
  id: string
  guestId: string
  guestName: string
  level: GuestShareLevel
  expiresAt: string | null
  createdAt: string
  /** Faux quand l'échéance est passée : le partage ne donne plus rien. */
  live: boolean
}

/** Un invité que l'on peut choisir pour un partage : connu de la portée et actif ou en attente d'activation. */
export type GuestCandidateView = { id: string; displayName: string }

/**
 * Partages d'un élément : le nombre de partages vivants pour toute personne qui le lit ; la liste et les invités
 * possibles pour qui les gère (vides sinon).
 */
export type GuestSharesSummary = {
  liveCount: number
  canManage: boolean
  shares: GuestShareView[]
  candidates: GuestCandidateView[]
}

/** Un partage dans la liste des invités d'un projet ou d'un espace. */
export type GuestScopeShareView = GuestShareView & {
  target: {
    kind: 'ticket' | 'page'
    key: string | null
    number: number | null
    pageId: string | null
  }
  title: string
}

export type GuestScopeGuestView = {
  id: string
  displayName: string
  email: string
  status: 'invited' | 'active' | 'deactivated'
  shares: GuestScopeShareView[]
}

/** Invités d'un projet ou d'un espace : l'interrupteur de l'instance, celui de la portée et la liste. */
export type GuestScopeView = {
  instanceEnabled: boolean
  enabled: boolean
  guests: GuestScopeGuestView[]
}

/** Un compte invité dans l'administration de l'instance. */
export type GuestAccountView = {
  id: string
  displayName: string
  email: string
  status: 'invited' | 'active' | 'deactivated'
  createdAt: string
  lastSignInAt: string | null
  /** Les projets et espaces auxquels l'administration l'a rattaché. */
  scopes: GuestScopeChoice[]
  shares: (GuestScopeShareView & { scopeName: string })[]
}

/** Un projet ou un espace autonome auquel un invité peut être rattaché. */
export type GuestScopeChoice = { kind: 'project' | 'space'; id: string; name: string }

export type GuestAdminView = {
  enabled: boolean
  guests: GuestAccountView[]
  /** Les projets et espaces autonomes non archivés, pour rattacher un invité. */
  scopeChoices: GuestScopeChoice[]
}
