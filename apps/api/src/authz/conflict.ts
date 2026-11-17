// -- Imports bibliothèques --
import { ConflictException } from '@nestjs/common'

/** Motifs de refus d'une écriture incompatible avec l'état des données ; l'interface s'y réfère par le code. */
const CONFLICTS = {
  last_admin: 'Le dernier administrateur ne peut pas être retiré.',
  role_in_use: 'Ce rôle est encore accordé.',
  system_role: 'Un rôle système ne se modifie pas.',
  inactive_user: "Ce compte n'est pas actif.",
  already_granted: 'Ce rôle est déjà accordé.',
  already_member: 'Ce compte est déjà membre.',
  key_taken: 'Cette clé de projet est déjà utilisée.',
  name_taken: 'Ce nom est déjà utilisé.',
} as const

export type ConflictReason = keyof typeof CONFLICTS

/** Réponse 409 avec un motif stable (`reason`) et un texte sans détail sur le reste des données. */
export const conflict = (reason: ConflictReason): ConflictException =>
  new ConflictException({ statusCode: 409, message: CONFLICTS[reason], reason })
