import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * Les lignes de la matrice pour les webhooks sortants : la liste des destinations autorisées (clé d'instance) et les
 * webhooks d'un projet avec leurs livraisons (une seule clé, tenue par l'administrateur du projet). Les corps vides et
 * les identifiants inconnus sont voulus : un profil admis reçoit la réponse du gestionnaire, jamais un refus de la garde.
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
const INSTANCE_MANAGERS: readonly Persona[] = ['instanceAdmin']

const withSession = (persona: Persona, answer: number): number =>
  persona === 'anonymous' || persona === 'deactivated' ? 401 : answer

const expectation = (answer: (persona: Persona) => number): Expectation =>
  Object.fromEntries(PERSONAS.map((persona) => [persona, answer(persona)])) as Expectation

const onInstance = (ok: number): Row => ({
  kind: 'permission',
  key: 'instance.integrations.manage',
  expect: expectation((persona) =>
    withSession(persona, INSTANCE_MANAGERS.includes(persona) ? ok : 403),
  ),
})

/** Route de projet : 404 pour qui ne lit pas le projet, 403 pour qui le lit sans la clé, `ok` pour qui gère les webhooks. */
const onProject = (ok: number): Row => ({
  kind: 'permission',
  key: 'project.webhooks.manage',
  expect: expectation((persona) =>
    withSession(
      persona,
      MANAGERS_OF_A.includes(persona) ? ok : READERS_OF_A.includes(persona) ? 403 : 404,
    ),
  ),
})

const DESTINATIONS = 'admin/integrations/webhook-destinations'
const HOOKS = 'projects/:projectId/webhooks'

export const WEBHOOK_ROWS: Record<string, Row> = {
  [`GET /api/${DESTINATIONS}`]: onInstance(200),
  [`POST /api/${DESTINATIONS}`]: onInstance(400),
  [`DELETE /api/${DESTINATIONS}/:destinationId`]: onInstance(404),

  [`GET /api/${HOOKS}`]: onProject(200),
  [`POST /api/${HOOKS}`]: onProject(400),
  [`PATCH /api/${HOOKS}/:webhookId`]: onProject(400),
  [`DELETE /api/${HOOKS}/:webhookId`]: onProject(404),
  [`POST /api/${HOOKS}/:webhookId/rotate-secret`]: onProject(404),
  [`POST /api/${HOOKS}/:webhookId/test`]: onProject(404),
  [`GET /api/${HOOKS}/:webhookId/deliveries`]: onProject(404),
  [`POST /api/${HOOKS}/:webhookId/deliveries/:deliveryId/replay`]: onProject(404),
}
