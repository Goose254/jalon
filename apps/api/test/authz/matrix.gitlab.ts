import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * Les lignes de la matrice pour le lien avec GitLab : les connexions de l'instance, les liens et leurs réglages, les
 * règles d'automatisation, le panneau de développement d'un ticket et ses actions. Les corps vides et les identifiants
 * inconnus sont voulus : un profil admis reçoit la réponse du gestionnaire, jamais un refus de la garde. Le récepteur
 * de webhooks est ouvert : un lien inconnu répond 404 à tous.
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

/** Qui tient chacune des clés de ces routes. */
const HOLDERS = {
  'instance.integrations.manage': ['instanceAdmin'],
  'project.read': READERS_OF_A,
  'project.settings.manage': ['adminA'],
  'project.workflow.manage': ['adminA', 'workflowManagerA'],
} as const satisfies Record<string, readonly Persona[]>

/** Profils qui peuvent modifier le ticket de référence (`MXA-1`, déclaré par `memberA`). */
const EDITORS_OF_ISSUE: readonly Persona[] = ['memberA', 'leadA', 'adminA']

const withSession = (persona: Persona, answer: number): number =>
  persona === 'anonymous' || persona === 'deactivated' ? 401 : answer

const expectation = (answer: (persona: Persona) => number): Expectation =>
  Object.fromEntries(PERSONAS.map((persona) => [persona, answer(persona)])) as Expectation

const onInstance = (ok: number): Row => ({
  kind: 'permission',
  key: 'instance.integrations.manage',
  expect: expectation((persona) =>
    withSession(
      persona,
      HOLDERS['instance.integrations.manage'].includes(persona as never) ? ok : 403,
    ),
  ),
})

const onProject = (key: keyof typeof HOLDERS & `project.${string}`, ok: number): Row => ({
  kind: 'permission',
  key,
  expect: expectation((persona) =>
    withSession(
      persona,
      (HOLDERS[key] as readonly Persona[]).includes(persona)
        ? ok
        : READERS_OF_A.includes(persona)
          ? 403
          : 404,
    ),
  ),
})

/** Route ouverte à la lecture du projet dont le service réserve la réponse à qui peut modifier le ticket. */
const editIssue = (ok: number): Row => ({
  kind: 'permission',
  key: 'project.read',
  expect: expectation((persona) =>
    withSession(
      persona,
      EDITORS_OF_ISSUE.includes(persona) ? ok : READERS_OF_A.includes(persona) ? 403 : 404,
    ),
  ),
})

const BASE = 'projects/:projectId'
const ISSUE = `${BASE}/issues/:number/development`

export const GITLAB_ROWS: Record<string, Row> = {
  'POST /hooks/gitlab/:linkId': {
    kind: 'public',
    expect: expectation(() => 404),
  },

  'GET /api/admin/integrations/gitlab/connections': onInstance(200),
  'POST /api/admin/integrations/gitlab/connections': onInstance(400),
  'PATCH /api/admin/integrations/gitlab/connections/:connectionId': onInstance(400),
  'DELETE /api/admin/integrations/gitlab/connections/:connectionId': onInstance(404),

  [`GET /api/${BASE}/gitlab/connections`]: onProject('project.settings.manage', 200),
  [`GET /api/${BASE}/gitlab/links`]: onProject('project.settings.manage', 200),
  [`POST /api/${BASE}/gitlab/links`]: onProject('project.settings.manage', 400),
  [`PATCH /api/${BASE}/gitlab/links/:linkId`]: onProject('project.settings.manage', 400),
  [`DELETE /api/${BASE}/gitlab/links/:linkId`]: onProject('project.settings.manage', 404),
  [`POST /api/${BASE}/gitlab/links/:linkId/register-webhook`]: onProject(
    'project.settings.manage',
    404,
  ),
  [`GET /api/${BASE}/gitlab/links/:linkId/health`]: onProject('project.settings.manage', 404),
  [`POST /api/${BASE}/gitlab/links/:linkId/reconcile`]: onProject('project.settings.manage', 404),
  [`GET /api/${BASE}/gitlab/events/dead`]: onProject('project.settings.manage', 200),
  [`POST /api/${BASE}/gitlab/events/:eventId/replay`]: onProject('project.settings.manage', 404),

  [`GET /api/${BASE}/gitlab/automations`]: onProject('project.read', 200),
  [`POST /api/${BASE}/gitlab/automations`]: onProject('project.workflow.manage', 400),
  [`PATCH /api/${BASE}/gitlab/automations/:automationId`]: onProject(
    'project.workflow.manage',
    400,
  ),
  [`DELETE /api/${BASE}/gitlab/automations/:automationId`]: onProject(
    'project.workflow.manage',
    404,
  ),

  [`GET /api/${ISSUE}`]: onProject('project.read', 200),
  // Marqueur de lecture ; le service réserve l'action à qui peut modifier le ticket (sans lien : 409).
  [`POST /api/${ISSUE}/branches`]: editIssue(409),
  [`POST /api/${ISSUE}/merge-requests`]: onProject('project.read', 400),
}
