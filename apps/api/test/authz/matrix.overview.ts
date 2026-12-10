import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * Les lignes de la matrice pour l'accueil, le flux d'activité, les rapports et le mode des limites d'en-cours. Les
 * routes personnelles sont ouvertes à tout compte actif : ce qu'elles servent est borné dans le dépôt par ce que la
 * personne lit. Les routes d'un projet suivent sa lecture ; les corps vides et les identifiants inconnus sont voulus.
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

const WORKFLOW_MANAGERS: readonly Persona[] = ['adminA', 'workflowManagerA']

const withSession = (persona: Persona, answer: number): number =>
  persona === 'anonymous' || persona === 'deactivated' ? 401 : answer

const personal = (ok: number): Row => ({
  kind: 'authenticated',
  expect: Object.fromEntries(
    PERSONAS.map((persona) => [persona, withSession(persona, ok)]),
  ) as Expectation,
})

const project = (key: 'project.read' | 'project.workflow.manage', ok: number): Row => {
  const holders = key === 'project.read' ? READERS_OF_A : WORKFLOW_MANAGERS

  return {
    kind: 'permission',
    key,
    expect: Object.fromEntries(
      PERSONAS.map((persona) => [
        persona,
        withSession(
          persona,
          holders.includes(persona) ? ok : READERS_OF_A.includes(persona) ? 403 : 404,
        ),
      ]),
    ) as Expectation,
  }
}

const BASE = 'projects/:projectId'

export const OVERVIEW_ROWS: Record<string, Row> = {
  'GET /api/home': personal(200),
  'PUT /api/home/layout': personal(400),
  'GET /api/recents': personal(200),
  'POST /api/recents': personal(400),
  'GET /api/activity': personal(200),

  [`GET /api/${BASE}/activity`]: project('project.read', 200),
  [`GET /api/${BASE}/reports`]: project('project.read', 200),
  [`GET /api/${BASE}/reports/burndown`]: project('project.read', 404),
  [`GET /api/${BASE}/reports/velocity`]: project('project.read', 200),
  [`GET /api/${BASE}/reports/cumulative-flow`]: project('project.read', 200),
  [`GET /api/${BASE}/reports/cycle-time`]: project('project.read', 200),
  [`GET /api/${BASE}/reports/versions/:versionId`]: project('project.read', 404),
  [`GET /api/${BASE}/overview`]: project('project.read', 200),

  [`PUT /api/${BASE}/workflow/wip-blocking`]: project('project.workflow.manage', 400),
}
