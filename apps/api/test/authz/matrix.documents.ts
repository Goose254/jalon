import type { PermissionKey } from '@jalon/shared'

import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * Les lignes de la matrice pour les espaces documentaires et leurs pages. Toutes visent l'espace autonome S du
 * monde, que seuls `spaceViewer`, `spaceMember` et `spaceAdmin` lisent : les autres profils reçoivent un 404, exactement
 * comme pour un espace inconnu. Les corps vides et les identifiants inconnus sont voulus, comme ailleurs.
 */

const READERS_OF_S: readonly Persona[] = ['spaceViewer', 'spaceMember', 'spaceAdmin']

const WRITERS: readonly Persona[] = ['spaceMember', 'spaceAdmin']

const MANAGERS: readonly Persona[] = ['spaceAdmin']

const withSession = (persona: Persona, answer: number): number =>
  persona === 'anonymous' || persona === 'deactivated' ? 401 : answer

const expectation = (answer: (persona: Persona) => number): Expectation =>
  Object.fromEntries(PERSONAS.map((persona) => [persona, answer(persona)])) as Expectation

/** Route sur l'espace S ou l'une de ses pages : 404 pour qui ne lit pas l'espace, 403 pour qui le lit sans la clé. */
const onSpace = (key: PermissionKey, holders: readonly Persona[], ok: number): Row => ({
  kind: 'permission',
  key,
  expect: expectation((persona) =>
    withSession(
      persona,
      holders.includes(persona) ? ok : READERS_OF_S.includes(persona) ? 403 : 404,
    ),
  ),
})

/** Route d'instance : 401 sans session valable, `ok` pour les porteurs, 403 pour les autres. */
const onInstance = (key: PermissionKey, holders: readonly Persona[], ok: number): Row => ({
  kind: 'permission',
  key,
  expect: expectation((persona) => withSession(persona, holders.includes(persona) ? ok : 403)),
})

const authenticated = (ok: number): Row => ({
  kind: 'authenticated',
  expect: expectation((persona) => withSession(persona, ok)),
})

export const DOCUMENT_ROWS: Record<string, Row> = {
  'POST /api/spaces': onInstance('instance.spaces.create', ['instanceAdmin', 'spaceCreator'], 400),
  'GET /api/spaces': authenticated(200),
  'GET /api/spaces/:spaceId': onSpace('page.read', READERS_OF_S, 200),
  'PATCH /api/spaces/:spaceId': onSpace('space.settings.manage', MANAGERS, 400),
  'POST /api/spaces/:spaceId/archive': onSpace('space.settings.manage', MANAGERS, 200),
  'POST /api/spaces/:spaceId/restore': onSpace('space.settings.manage', MANAGERS, 200),
  'GET /api/spaces/:spaceId/members': onSpace('page.read', READERS_OF_S, 200),
  'POST /api/spaces/:spaceId/members': onSpace('space.members.manage', MANAGERS, 400),
  'PATCH /api/spaces/:spaceId/members/:bindingId': onSpace('space.members.manage', MANAGERS, 400),
  'DELETE /api/spaces/:spaceId/members/:bindingId': onSpace('space.members.manage', MANAGERS, 404),
  // Marqueur de lecture ; le service réserve la liste à qui gère les membres.
  'GET /api/spaces/:spaceId/roles': onSpace('page.read', MANAGERS, 200),

  'GET /api/admin/spaces': onInstance('instance.projects.administer', ['instanceAdmin'], 200),
  'POST /api/admin/spaces/:spaceId/self-grant': onInstance(
    'instance.projects.administer',
    ['instanceAdmin'],
    400,
  ),

  'GET /api/spaces/:spaceId/pages': onSpace('page.read', READERS_OF_S, 200),
  'GET /api/spaces/:spaceId/root-pages': onSpace('page.read', READERS_OF_S, 200),
  'GET /api/spaces/:spaceId/pages/archived': onSpace('page.delete', MANAGERS, 200),
  'POST /api/spaces/:spaceId/pages': onSpace('page.create', WRITERS, 400),
  'GET /api/spaces/:spaceId/listing': onSpace('page.read', READERS_OF_S, 200),
  'GET /api/pages/:pageId': onSpace('page.read', READERS_OF_S, 200),
  'GET /api/pages/:pageId/listing': onSpace('page.read', READERS_OF_S, 200),
  'GET /api/pages/:pageId/children': onSpace('page.read', READERS_OF_S, 200),
  'PATCH /api/pages/:pageId': onSpace('page.edit', WRITERS, 400),
  'PUT /api/pages/:pageId/content': onSpace('page.edit', WRITERS, 400),
  'POST /api/pages/:pageId/collab-ticket': onSpace('page.read', READERS_OF_S, 200),
  'POST /api/pages/:pageId/move': onSpace('page.edit', WRITERS, 400),
  // Marqueur de lecture ; le service réserve la copie à qui peut créer à la place de la page.
  'POST /api/pages/:pageId/duplicate': onSpace('page.read', WRITERS, 201),
  'POST /api/pages/:pageId/archive': onSpace('page.delete', MANAGERS, 200),
  'POST /api/pages/:pageId/restore': onSpace('page.delete', MANAGERS, 200),
  'GET /api/pages/:pageId/restrictions': onSpace('page.read', READERS_OF_S, 200),
  'PUT /api/pages/:pageId/restrictions/:kind': onSpace('page.restrict', MANAGERS, 400),
  'DELETE /api/pages/:pageId/restrictions/:kind': onSpace('page.restrict', MANAGERS, 204),

  'GET /api/pages/:pageId/versions': onSpace('page.read', READERS_OF_S, 200),
  'GET /api/pages/:pageId/versions/:versionId': onSpace('page.read', READERS_OF_S, 404),
  // Les profils d'écriture passent l'un après l'autre sur la même page : le premier crée la version (201), le second
  // la retrouve inchangée (200).
  'POST /api/pages/:pageId/versions': {
    ...onSpace('page.edit', WRITERS, 201),
    expect: {
      ...onSpace('page.edit', WRITERS, 201).expect,
      spaceAdmin: 200,
    },
  },
  'PATCH /api/pages/:pageId/versions/:versionId': onSpace('page.edit', WRITERS, 400),
  'POST /api/pages/:pageId/versions/:versionId/restore': onSpace('page.edit', WRITERS, 404),

  'GET /api/pages/:pageId/comments': onSpace('page.read', READERS_OF_S, 200),
  'POST /api/pages/:pageId/comments': onSpace('page.comment', WRITERS, 400),
  'PATCH /api/pages/:pageId/comments/:commentId': onSpace('page.comment', WRITERS, 400),
  // Les droits de la suppression se décident dans le service : un commentaire inconnu répond 404 à tout lecteur.
  'DELETE /api/pages/:pageId/comments/:commentId': onSpace('page.read', READERS_OF_S, 404),
  'POST /api/pages/:pageId/comments/:commentId/resolve': onSpace('page.comment', WRITERS, 404),
  'POST /api/pages/:pageId/comments/:commentId/reopen': onSpace('page.comment', WRITERS, 404),

  'GET /api/pages/:pageId/attachments': onSpace('page.read', READERS_OF_S, 200),
  // Le corps de la matrice est du JSON : un porteur de la clé reçoit 400, faute d'un envoi multipart.
  'POST /api/pages/:pageId/attachments': onSpace('page.edit', WRITERS, 400),
  'GET /api/pages/:pageId/attachments/:attachmentId/content': onSpace(
    'page.read',
    READERS_OF_S,
    404,
  ),
  'GET /api/pages/:pageId/attachments/:attachmentId/image': onSpace('page.read', READERS_OF_S, 404),
  'DELETE /api/pages/:pageId/attachments/:attachmentId': onSpace('page.read', READERS_OF_S, 404),

  'GET /api/pages/:pageId/references': onSpace('page.read', READERS_OF_S, 200),
  'GET /api/pages/:pageId/mentioned-in': onSpace('page.read', READERS_OF_S, 200),
  // Le corps vide d'un ajout est refusé (400) ; un lien inconnu répond 404 à tout porteur de la clé.
  'GET /api/pages/:pageId/relations': onSpace('page.read', READERS_OF_S, 200),
  'POST /api/pages/:pageId/relations': onSpace('page.edit', WRITERS, 400),
  'DELETE /api/pages/:pageId/relations/:relationId': onSpace('page.edit', WRITERS, 404),
  'GET /api/page-favourites': authenticated(200),
  'PUT /api/pages/:pageId/favourite': onSpace('page.read', READERS_OF_S, 204),
  'DELETE /api/pages/:pageId/favourite': onSpace('page.read', READERS_OF_S, 204),
  'GET /api/pages/:pageId/export.md': onSpace('page.read', READERS_OF_S, 200),
  'POST /api/references/resolve': authenticated(400),

  'GET /api/admin/page-orphans': onInstance('instance.projects.administer', ['instanceAdmin'], 200),
  'POST /api/admin/page-orphans/:pageId/unrestrict': onInstance(
    'instance.projects.administer',
    ['instanceAdmin'],
    400,
  ),

  'GET /api/page-notifications': authenticated(200),
  'POST /api/page-notifications/read-all': authenticated(200),
  'POST /api/page-notifications/:id/read': authenticated(404),
}
