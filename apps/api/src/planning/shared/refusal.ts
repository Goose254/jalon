// -- Imports bibliothèques --
import { BadRequestException, NotFoundException } from '@nestjs/common'
import type { HttpException } from '@nestjs/common'

// -- Imports internes --
import { conflict } from '../../authz/conflict.js'
import type { ConflictReason } from '../../authz/conflict.js'

/** Refus levé dans une transaction pour la défaire ; `guarded` le traduit en réponse HTTP. */
export class Refusal extends Error {
  constructor(readonly kind: ConflictReason | 'not_found' | 'invalid') {
    super(kind)
  }
}

const toHttp = (refusal: Refusal): HttpException => {
  switch (refusal.kind) {
    case 'not_found':
      return new NotFoundException()
    case 'invalid':
      return new BadRequestException('Requête invalide.')
    default:
      return conflict(refusal.kind)
  }
}

/** Exécute `work` et rend sa valeur ; un refus devient la réponse HTTP qui le dit, toute autre erreur remonte. */
export const guarded = async <T>(work: () => Promise<T>): Promise<T> => {
  try {
    return await work()
  } catch (error) {
    throw error instanceof Refusal ? toHttp(error) : error
  }
}
