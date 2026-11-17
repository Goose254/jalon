// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type { Placement } from './rank.repo.js'

/** Les trois façons de donner une place : avant un ticket, après un ticket, ou en haut ou en bas. */
export const placementFields = {
  before: z.uuid().optional(),
  after: z.uuid().optional(),
  at: z.enum(['top', 'bottom']).optional(),
}

type PlacementBody = {
  before?: string | undefined
  after?: string | undefined
  at?: 'top' | 'bottom' | undefined
}

/** Au plus une des trois façons est donnée. */
export const atMostOnePlacement = (body: PlacementBody): boolean =>
  [body.before, body.after, body.at].filter((value) => value !== undefined).length <= 1

/** La place demandée ; `fallback` quand le corps n'en donne aucune. */
export const placementOf = (body: PlacementBody, fallback: Placement): Placement => {
  if (body.before !== undefined) {
    return { before: body.before }
  }
  if (body.after !== undefined) {
    return { after: body.after }
  }

  return body.at === undefined ? fallback : { at: body.at }
}

/** Classer un ticket : sa version, et exactement une place. */
export const rankIssueBody = z
  .object({ issueId: z.uuid(), version: z.number().int().min(1), ...placementFields })
  .strict()
  .refine(
    (body) =>
      [body.before, body.after, body.at].filter((value) => value !== undefined).length === 1,
  )

export type RankIssueBody = z.infer<typeof rankIssueBody>
