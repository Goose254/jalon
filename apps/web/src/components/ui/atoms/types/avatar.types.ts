// -- Imports bibliothèques --
import type { AvatarPreset, AvatarRef } from '@jalon/shared'

// -- Imports internes --
import type { ActorKind } from '@/types/shared/actor.types'

/** Teinte de fond d'une image intégrée : un nom de la palette du thème */
export type PresetGround = 'info' | 'accent' | 'ok' | 'warn' | 'danger' | 'neutral'

/** Rôle d'une couleur dans un dessin : 0 reprend le fond (une découpe), 1 à 3 les teintes du dessin */
export type PresetTone = 0 | 1 | 2 | 3

/** Une forme d'un dessin : un tracé SVG rempli d'une teinte */
export type PresetShape = {
  /** Tracé SVG, dans un repère de 64 sur 64 */
  d: string
  /** Teinte de remplissage */
  tone: PresetTone
  /** Opacité, entre 0 et 1 ; absente : pleine */
  opacity?: number
}

/** Le dessin d'une image intégrée */
export type PresetDefinition = {
  ground: PresetGround
  shapes: readonly PresetShape[]
}

/** Propriétés d'une image intégrée */
export type PresetAvatarProps = {
  /** Nom de l'image dans la liste fermée */
  preset: AvatarPreset
}

/** Ce que l'avatar a besoin de savoir d'un compte : tout vient de la référence de compte que l'API sert */
export type AvatarPerson = {
  /** Identifiant du compte ; sans lui, une image déposée ne peut pas se charger et les initiales la remplacent */
  id?: string
  /** Nom complet dont les initiales sont tirées */
  displayName: string
  /** Nature du compte ; absente, une personne */
  kind?: ActorKind
  /** Avatar du compte ; absent, les initiales */
  avatar?: AvatarRef | null
}

/** État du chargement d'une image déposée, pour l'adresse demandée */
export type ImageLoad = {
  /** Adresse de l'image */
  src: string
  /** Résultat du chargement */
  status: 'loaded' | 'failed'
}
