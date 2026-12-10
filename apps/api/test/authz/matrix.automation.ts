import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * Les lignes de la matrice pour les règles d'automatisation d'un projet. Lecture comme écriture sont réservées au rôle
 * qui tient `project.automation.manage` (l'administrateur du projet A) : le membre et le responsable reçoivent 403, qui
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
  key: 'project.automation.manage',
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

const RULES = 'projects/:projectId/automation-rules'

export const AUTOMATION_ROWS: Record<string, Row> = {
  [`GET /api/${RULES}`]: manage(200),
  [`GET /api/${RULES}/:ruleId`]: manage(404),
  [`GET /api/${RULES}/:ruleId/runs`]: manage(404),
  [`POST /api/${RULES}`]: manage(400),
  [`PUT /api/${RULES}/order`]: manage(400),
  [`PATCH /api/${RULES}/:ruleId`]: manage(400),
  [`PUT /api/${RULES}/:ruleId/enabled`]: manage(400),
  [`DELETE /api/${RULES}/:ruleId`]: manage(404),
}
