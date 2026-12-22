import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * Les lignes de la matrice pour les tickets récurrents d'un projet. Lecture comme écriture sont réservées au rôle
 * qui tient `project.recurrence.manage` (l'administrateur du projet A) : le membre et le responsable reçoivent 403, qui
 * ne lit pas le projet 404. Les corps vides et les identifiants inconnus sont voulus : un profil admis reçoit la
 * réponse du gestionnaire, jamais un refus de la garde.
 */

const READERS_OF_A: readonly Persona[] = [
  'viewerA',
  'memberA',
  'leadA',
  'adminA',
  'groupMemberA',
  'customManagerA',
  'workflowManagerA',
]

const MANAGERS_OF_A: readonly Persona[] = ['adminA']

const manage = (ok: number): Row => ({
  kind: 'permission',
  key: 'project.recurrence.manage',
  expect: Object.fromEntries(
    PERSONAS.map((persona) => [
      persona,
      persona === 'anonymous' || persona === 'deactivated'
        ? 401
        : MANAGERS_OF_A.includes(persona)
          ? ok
          : READERS_OF_A.includes(persona)
            ? 403
            : 404,
    ]),
  ) as Expectation,
})

const RECURRENCES = 'projects/:projectId/recurrences'

export const RECURRENCE_ROWS: Record<string, Row> = {
  [`GET /api/${RECURRENCES}`]: manage(200),
  [`GET /api/${RECURRENCES}/:recurrenceId`]: manage(404),
  [`GET /api/${RECURRENCES}/:recurrenceId/runs`]: manage(404),
  [`POST /api/${RECURRENCES}`]: manage(400),
  [`PATCH /api/${RECURRENCES}/:recurrenceId`]: manage(400),
  [`PUT /api/${RECURRENCES}/:recurrenceId/enabled`]: manage(400),
  [`POST /api/${RECURRENCES}/:recurrenceId/run`]: manage(404),
  [`DELETE /api/${RECURRENCES}/:recurrenceId`]: manage(404),
}
