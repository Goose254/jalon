import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * Les lignes de la matrice pour la planification : classement, backlog, tableau, sprints, versions, epics et feuille de
 * route. La lecture suit le projet ; chaque écriture suit la clé de son marqueur. Les corps vides et les identifiants
 * inconnus sont voulus : un profil admis reçoit la réponse du gestionnaire, jamais un refus de la garde.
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

/** Qui tient chacune des clés de ces routes sur le projet A. */
const HOLDERS = {
  'project.read': READERS_OF_A,
  'issue.edit.any': ['leadA', 'adminA'],
  'sprint.manage': ['leadA', 'adminA'],
  'project.versions.manage': ['leadA', 'adminA'],
} as const satisfies Record<string, readonly Persona[]>

type PlanningKey = keyof typeof HOLDERS

const rowFor = (key: PlanningKey, ok: number): Row => ({
  kind: 'permission',
  key,
  expect: Object.fromEntries(
    PERSONAS.map((persona) => [
      persona,
      persona === 'anonymous' || persona === 'deactivated'
        ? 401
        : (HOLDERS[key] as readonly Persona[]).includes(persona)
          ? ok
          : READERS_OF_A.includes(persona)
            ? 403
            : 404,
    ]),
  ) as Expectation,
})

const read = (ok: number): Row => rowFor('project.read', ok)
const rank = (ok: number): Row => rowFor('issue.edit.any', ok)
const sprint = (ok: number): Row => rowFor('sprint.manage', ok)
const version = (ok: number): Row => rowFor('project.versions.manage', ok)

const BASE = 'projects/:projectId'

export const PLANNING_ROWS: Record<string, Row> = {
  [`POST /api/${BASE}/issues/rank`]: rank(400),
  [`GET /api/${BASE}/backlog`]: read(200),

  [`GET /api/${BASE}/board`]: read(200),
  // Marqueur de lecture ; le service décide du déplacement (transition ou classement).
  [`POST /api/${BASE}/board/move`]: read(400),

  [`GET /api/${BASE}/sprints`]: read(200),
  [`POST /api/${BASE}/sprints`]: sprint(400),
  [`PUT /api/${BASE}/sprints/enabled`]: sprint(400),
  [`PUT /api/${BASE}/sprints/order`]: sprint(400),
  [`PATCH /api/${BASE}/sprints/:sprintId`]: sprint(400),
  [`DELETE /api/${BASE}/sprints/:sprintId`]: sprint(404),
  [`POST /api/${BASE}/sprints/:sprintId/issues`]: sprint(400),
  [`POST /api/${BASE}/sprints/:sprintId/issues/remove`]: sprint(400),
  [`POST /api/${BASE}/sprints/:sprintId/start`]: sprint(400),
  [`POST /api/${BASE}/sprints/:sprintId/complete`]: sprint(404),
  [`GET /api/${BASE}/sprints/:sprintId/report`]: read(404),

  [`GET /api/${BASE}/versions`]: read(200),
  [`POST /api/${BASE}/versions`]: version(400),
  [`PATCH /api/${BASE}/versions/:versionId`]: version(400),
  [`POST /api/${BASE}/versions/:versionId/release`]: version(404),
  [`POST /api/${BASE}/versions/:versionId/archive`]: version(404),
  [`DELETE /api/${BASE}/versions/:versionId`]: version(404),
  [`GET /api/${BASE}/versions/:versionId/issues`]: read(404),
  [`GET /api/${BASE}/versions/:versionId/summary`]: read(404),

  [`GET /api/${BASE}/epics`]: read(200),
  [`GET /api/${BASE}/roadmap`]: read(200),
  // Sans période, la requête du calendrier est une 400 pour tout lecteur.
  [`GET /api/${BASE}/calendar`]: read(400),
  [`GET /api/${BASE}/calendar/export`]: read(400),
}
