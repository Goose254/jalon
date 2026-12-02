import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * Les lignes de la matrice pour les connexions d'assistants. Les documents de découverte et les points d'entrée OAuth
 * sont ouverts : la réponse ne dépend d'aucune session (un corps vide est une 400, une demande d'autorisation sans
 * paramètre mène à la page d'erreur de Jalon). L'écran de consentement et les listes demandent une session ; une demande
 * ou une connexion inconnue répond 404.
 */

const withSession = (persona: Persona, answer: number): number =>
  persona === 'anonymous' || persona === 'deactivated' ? 401 : answer

const expectation = (answer: (persona: Persona) => number): Expectation =>
  Object.fromEntries(PERSONAS.map((persona) => [persona, answer(persona)])) as Expectation

const open = (status: number): Row => ({ kind: 'public', expect: expectation(() => status) })

const session = (ok: number): Row => ({
  kind: 'authenticated',
  expect: expectation((persona) => withSession(persona, ok)),
})

const usersManager = (ok: number): Row => ({
  kind: 'permission',
  key: 'instance.users.manage',
  expect: expectation((persona) => withSession(persona, persona === 'instanceAdmin' ? ok : 403)),
})

export const OAUTH_ROWS: Record<string, Row> = {
  'GET /.well-known/oauth-protected-resource/api/mcp': open(200),
  'GET /.well-known/oauth-protected-resource': open(200),
  'GET /.well-known/oauth-authorization-server': open(200),
  'POST /api/oauth/register': open(400),
  'GET /api/oauth/authorize': open(302),
  'POST /api/oauth/token': open(400),
  'POST /api/oauth/revoke': open(400),
  'GET /api/assistants/requests/:id': session(404),
  'POST /api/assistants/requests/:id/decision': session(400),
  'GET /api/account/assistants': session(200),
  'DELETE /api/account/assistants/:connectionId': session(404),
  'GET /api/admin/users/:id/assistants': usersManager(404),
  'DELETE /api/admin/users/:id/assistants/:connectionId': usersManager(404),
}
