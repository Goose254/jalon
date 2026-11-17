// -- Imports bibliothèques --
import { NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { issueNumberParam } from './issue.schemas.js'

/** Numéro de ticket d'un chemin ; une valeur qui n'en est pas un désigne un ticket qui n'existe pas. */
export const issueNumber = (value: string): number => {
  const parsed = issueNumberParam.safeParse(value)
  if (!parsed.success) {
    throw new NotFoundException()
  }

  return parsed.data
}
