/*
 * Avatars des personnes : les trois sortes, les images intégrées (liste fermée) et les bornes d'une image déposée,
 * partagées entre l'API et l'interface. Aucun nom d'image ni adresse libre ne circule : un avatar se désigne par sa
 * sorte, un nom de la liste ou le numéro de version de l'image déposée.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

import type { AvatarColor } from './account.js'

/** Sortes d'avatar : initiales sur une couleur, image intégrée, image déposée par la personne. */
export const AVATAR_KINDS = ['initials', 'preset', 'image'] as const

export type AvatarKind = (typeof AVATAR_KINDS)[number]

/** Images intégrées : des formes abstraites dessinées par l'application, aucune n'est un visage. */
export const AVATAR_PRESETS = [
  'orbit',
  'prism',
  'wave',
  'peak',
  'leaf',
  'spark',
  'bloom',
  'tide',
  'arch',
  'dune',
  'ember',
  'grove',
  'haze',
  'kite',
  'mosaic',
  'pebble',
] as const

export type AvatarPreset = (typeof AVATAR_PRESETS)[number]

export const avatarPresetSchema = z.enum(AVATAR_PRESETS)

/**
 * L'avatar d'une personne tel que toutes les vues le citent. `color` accompagne les initiales, `preset` l'image
 * intégrée, `version` l'image déposée : elle change à chaque remplacement et sert de clé de cache à l'adresse de l'image.
 */
export type AvatarRef = {
  kind: AvatarKind
  color?: AvatarColor
  preset?: AvatarPreset
  version?: number
}

/** Types d'image acceptés au dépôt. */
export const AVATAR_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const

export type AvatarImageType = (typeof AVATAR_IMAGE_TYPES)[number]

/** Taille maximale du fichier choisi, avant que le navigateur le recadre et le réduise. */
export const AVATAR_PICK_MAX_BYTES = 2 * 1024 * 1024

/** Côté de l'image que le navigateur envoie, en pixels. */
export const AVATAR_TARGET_PX = 256

/** Bornes que le serveur impose au côté d'une image reçue, en pixels. */
export const AVATAR_MIN_PX = 16
export const AVATAR_MAX_PX = 512

/** Taille maximale d'une image reçue par le serveur, en octets : elle est déjà réduite. */
export const AVATAR_UPLOAD_MAX_BYTES = 1024 * 1024

/** Écart de côtés toléré pour une image dite carrée, en pixels. */
export const AVATAR_SQUARE_TOLERANCE_PX = 2
