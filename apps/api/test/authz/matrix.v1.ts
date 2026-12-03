import { TOKEN_PERSONAS } from './world.tokens.js'
import type { TokenPersona } from './world.tokens.js'

/*
 * La matrice de l'API publique : une ligne par route `/api/v1` et par route du serveur MCP, avec la réponse de chaque profil à jeton. Les
 * réponses sont écrites ici, jamais calculées depuis le code. Un jeton perdu (absent, mal formé, expiré, révoqué, compte
 * désactivé) ou un cookie de session reçoit 401 partout. Les identifiants inconnus et les corps vides sont voulus :
 * pour un profil admis, la réponse est celle du gestionnaire (400 pour un corps vide, 404 pour un identifiant inconnu).
 */

export type V1Expectation = Record<TokenPersona, number>

export type V1Row = { kind: 'permission' | 'authenticated'; key?: string; expect: V1Expectation }

const LOST: readonly TokenPersona[] = [
  'anonymous',
  'sessionCookie',
  'malformed',
  'expired',
  'revoked',
  'deactivated',
  'personalExpired',
  'personalRevoked',
  'personalOtherResource',
]

/** Jetons de connexions d'assistants valables : le serveur MCP seul les accepte, l'API publique répond 401. */
const PERSONAL: readonly TokenPersona[] = ['personalWrite', 'personalRead', 'personalOtherPerson']

/** Profils qui lisent le projet A : le jeton complet, le jeton réduit à la lecture et celui du compte large limité à B ne le lisent pas. */
const READ_A: readonly TokenPersona[] = ['full', 'narrowed']
const WRITE_A: readonly TokenPersona[] = ['full']
const READ_S: readonly TokenPersona[] = ['full', 'narrowed', 'onlyB']
const WRITE_S: readonly TokenPersona[] = ['full', 'onlyB']
const DELETE_S: readonly TokenPersona[] = ['full']

const expectation = (answer: (persona: TokenPersona) => number): V1Expectation =>
  Object.fromEntries(
    TOKEN_PERSONAS.map((persona) => [
      persona,
      LOST.includes(persona) || PERSONAL.includes(persona) ? 401 : answer(persona),
    ]),
  ) as V1Expectation

/** Route du serveur MCP : tout jeton valable, de compte de service ou de connexion, reçoit `ok`. */
const anyMcpToken = (ok: number): V1Row => ({
  kind: 'authenticated',
  expect: Object.fromEntries(
    TOKEN_PERSONAS.map((persona) => [persona, LOST.includes(persona) ? 401 : ok]),
  ) as V1Expectation,
})

/** Route sans ressource : tout jeton valable reçoit `ok`. */
const anyToken = (ok: number): V1Row => ({
  kind: 'authenticated',
  expect: expectation(() => ok),
})

/** Route sur le projet A : 404 pour qui ne le lit pas, 403 pour qui le lit sans la clé. */
const onA = (key: string, holders: readonly TokenPersona[], ok: number): V1Row => ({
  kind: 'permission',
  key,
  expect: expectation((persona) =>
    holders.includes(persona) ? ok : READ_A.includes(persona) ? 403 : 404,
  ),
})

/** Route sur l'espace S ou l'une de ses pages. */
const onS = (key: string, holders: readonly TokenPersona[], ok: number): V1Row => ({
  kind: 'permission',
  key,
  expect: expectation((persona) =>
    holders.includes(persona) ? ok : READ_S.includes(persona) ? 403 : 404,
  ),
})

export const V1_MATRIX: Record<string, V1Row> = {
  'GET /api/v1/openapi.json': anyToken(200),
  'GET /api/v1/projects': anyToken(200),
  'GET /api/v1/projects/:project': onA('project.read', READ_A, 200),
  'POST /api/v1/projects/:project/tickets': onA('issue.create', WRITE_A, 400),
  'GET /api/v1/projects/:project/versions': onA('project.read', READ_A, 200),
  'GET /api/v1/projects/:project/versions/:versionId': onA('project.read', READ_A, 404),
  'GET /api/v1/projects/:project/sprints': onA('project.read', READ_A, 200),
  'GET /api/v1/projects/:project/sprints/:sprintId': onA('project.read', READ_A, 404),

  'GET /api/v1/tickets': anyToken(200),
  'GET /api/v1/tickets/:key': onA('project.read', READ_A, 200),
  'PATCH /api/v1/tickets/:key': onA('project.read', READ_A, 400),
  'GET /api/v1/tickets/:key/transitions': onA('project.read', READ_A, 200),
  'POST /api/v1/tickets/:key/transitions': onA('issue.transition', WRITE_A, 400),
  'GET /api/v1/tickets/:key/comments': onA('project.read', READ_A, 200),
  'POST /api/v1/tickets/:key/comments': onA('issue.comment', WRITE_A, 400),
  'GET /api/v1/tickets/:key/links': onA('project.read', READ_A, 200),
  'POST /api/v1/tickets/:key/links': onA('project.read', READ_A, 400),
  'DELETE /api/v1/tickets/:key/links/:linkId': onA('project.read', READ_A, 404),
  'GET /api/v1/tickets/:key/attachments': onA('project.read', READ_A, 200),
  'GET /api/v1/tickets/:key/attachments/:attachmentId/content': onA('project.read', READ_A, 404),

  'GET /api/v1/search': anyToken(400),

  'GET /api/v1/spaces': anyToken(200),
  'GET /api/v1/spaces/:spaceId': onS('page.read', READ_S, 200),
  'GET /api/v1/spaces/:spaceId/pages': onS('page.read', READ_S, 200),
  'POST /api/v1/spaces/:spaceId/pages': onS('page.create', WRITE_S, 400),
  'GET /api/v1/pages/:pageId': onS('page.read', READ_S, 200),
  'GET /api/v1/pages/:pageId/children': onS('page.read', READ_S, 200),
  'PATCH /api/v1/pages/:pageId': onS('page.edit', WRITE_S, 400),
  'PUT /api/v1/pages/:pageId/content': onS('page.edit', WRITE_S, 400),
  'POST /api/v1/pages/:pageId/move': onS('page.edit', WRITE_S, 400),
  'POST /api/v1/pages/:pageId/archive': onS('page.delete', DELETE_S, 200),
  'POST /api/v1/pages/:pageId/restore': onS('page.delete', DELETE_S, 200),
  'GET /api/v1/pages/:pageId/comments': onS('page.read', READ_S, 200),
  'POST /api/v1/pages/:pageId/comments': onS('page.comment', WRITE_S, 400),

  // Le serveur MCP : aucune ressource, tout jeton valable est admis. `POST` avec un corps vide n'est pas un message
  // JSON-RPC (400) ; ce que le jeton peut faire ensuite se juge outil par outil (mcp-narrowing, mcp-visibility).
  'POST /api/mcp': anyMcpToken(400),
  'GET /api/mcp': anyMcpToken(405),
  'DELETE /api/mcp': anyMcpToken(405),
}
