// -- Imports bibliothèques --
import { BadRequestException } from '@nestjs/common'
import type { HttpException } from '@nestjs/common'

// -- Imports internes --
import type { WriteRejection } from './issue.types.js'
import { conflict } from '../authz/conflict.js'

/**
 * Réponse d'un refus de structure : une référence inconnue ou une couleur posée sur un ticket qui n'est pas un epic est
 * une requête invalide, une règle violée un conflit.
 */
export const rejection = (reason: WriteRejection): HttpException =>
  reason === 'unknown_type' ||
  reason === 'unknown_parent' ||
  reason === 'unknown_field' ||
  reason === 'unknown_sprint' ||
  reason === 'unknown_version' ||
  reason === 'unknown_anchor' ||
  reason === 'not_epic'
    ? new BadRequestException('Requête invalide.')
    : conflict(reason)
