import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * Les lignes de la matrice pour le suivi du temps. Le projet A du monde ne suit pas le temps : un profil admis par la
 * garde reçoit la réponse du gestionnaire (409 pour un projet sans suivi, 400 pour un corps ou une requête vides, 404
 * pour le numéro absent d'une suppression), jamais un refus de la garde. Qui ne lit pas le projet reçoit 404.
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

const LOGGERS_OF_A: readonly Persona[] = ['memberA', 'leadA', 'adminA', 'groupMemberA']
const REPORTERS_OF_A: readonly Persona[] = ['leadA', 'adminA']

const rowFor = (
  key: 'project.read' | 'issue.time.log' | 'project.time.report',
  holders: readonly Persona[],
  ok: number,
): Row => ({
  kind: 'permission',
  key,
  expect: Object.fromEntries(
    PERSONAS.map((persona) => [
      persona,
      persona === 'anonymous' || persona === 'deactivated'
        ? 401
        : holders.includes(persona)
          ? ok
          : READERS_OF_A.includes(persona)
            ? 403
            : 404,
    ]),
  ) as Expectation,
})

const read = (ok: number): Row => rowFor('project.read', READERS_OF_A, ok)
const log = (ok: number): Row => rowFor('issue.time.log', LOGGERS_OF_A, ok)
const report = (ok: number): Row => rowFor('project.time.report', REPORTERS_OF_A, ok)

const TIME = 'projects/:projectId/issues/:number/time'

export const TIME_ROWS: Record<string, Row> = {
  [`GET /api/${TIME}`]: read(409),
  [`POST /api/${TIME}/entries`]: log(400),
  [`PATCH /api/${TIME}/entries/:entryId`]: log(400),
  [`DELETE /api/${TIME}/entries/:entryId`]: log(404),
  [`PUT /api/${TIME}/estimate`]: read(400),
  'GET /api/projects/:projectId/reports/time': read(400),
  'GET /api/projects/:projectId/reports/time/export': report(400),
}
