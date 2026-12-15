import type { PermissionKey } from '@jalon/shared'

import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * L'accès invité dans la matrice. Deux parts :
 * - les lignes des routes nouvelles (gestion des invités par les membres et par l'instance, surface des invités) ;
 * - la réponse du profil `guest` sur TOUTES les routes, posée par `withGuest` à partir du marqueur : 403 sur toute
 *   route de session, sauf celles de `GUEST_SURFACE`, qui doivent être exactement les routes `@GuestAllowed` du code
 *   (le test le vérifie). Une route ajoutée plus tard est donc refusée à l'invité sans qu'on l'écrive ici.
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

const READERS_OF_S: readonly Persona[] = ['spaceViewer', 'spaceMember', 'spaceAdmin']

const GUESTS_KEY: PermissionKey = 'project.guests.manage'

const withSession = (persona: Persona, answer: number): number =>
  persona === 'anonymous' || persona === 'deactivated' ? 401 : answer

const expectation = (answer: (persona: Persona) => number): Expectation =>
  Object.fromEntries(PERSONAS.map((persona) => [persona, answer(persona)])) as Expectation

const onProject = (key: PermissionKey, holders: readonly Persona[], ok: number): Row => ({
  kind: 'permission',
  key,
  expect: expectation((persona) =>
    withSession(
      persona,
      holders.includes(persona) ? ok : READERS_OF_A.includes(persona) ? 403 : 404,
    ),
  ),
})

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

const onInstance = (key: PermissionKey, ok: number): Row => ({
  kind: 'permission',
  key,
  expect: expectation((persona) => withSession(persona, persona === 'instanceAdmin' ? ok : 403)),
})

/** Route de la surface invitée : toute autre session reçoit 403 ; la réponse de l'invité vient de `GUEST_SURFACE`. */
const guestOnly = (): Row => ({
  kind: 'authenticated',
  expect: expectation((persona) => withSession(persona, 403)),
})

const ISSUE = 'projects/:projectId/issues/:number'

export const GUEST_ROWS: Record<string, Row> = {
  'GET /api/projects/:projectId/guests': onProject(GUESTS_KEY, ['adminA'], 200),
  'PUT /api/projects/:projectId/guests/settings': onProject(GUESTS_KEY, ['adminA'], 400),
  [`GET /api/${ISSUE}/guest-shares`]: onProject('project.read', READERS_OF_A, 200),
  [`POST /api/${ISSUE}/guest-shares`]: onProject(GUESTS_KEY, ['adminA'], 400),
  [`DELETE /api/${ISSUE}/guest-shares/:shareId`]: onProject(GUESTS_KEY, ['adminA'], 404),
  [`PATCH /api/${ISSUE}/comments/:commentId/guest-visibility`]: onProject(
    GUESTS_KEY,
    ['adminA'],
    400,
  ),

  'GET /api/spaces/:spaceId/guests': onSpace(GUESTS_KEY, ['spaceAdmin'], 200),
  'PUT /api/spaces/:spaceId/guests/settings': onSpace(GUESTS_KEY, ['spaceAdmin'], 400),
  'GET /api/pages/:pageId/guest-shares': onSpace('page.read', READERS_OF_S, 200),
  'POST /api/pages/:pageId/guest-shares': onSpace(GUESTS_KEY, ['spaceAdmin'], 400),
  'DELETE /api/pages/:pageId/guest-shares/:shareId': onSpace(GUESTS_KEY, ['spaceAdmin'], 404),

  'GET /api/admin/guests': onInstance('instance.users.manage', 200),
  'PUT /api/admin/guests/settings': onInstance('instance.settings.manage', 400),
  'POST /api/admin/guests': onInstance('instance.users.manage', 400),
  'POST /api/admin/guests/:guestId/scopes': onInstance('instance.users.manage', 400),
  'DELETE /api/admin/guests/:guestId/scopes/:kind/:scopeId': onInstance(
    'instance.users.manage',
    400,
  ),
  'POST /api/admin/guests/:guestId/deactivate': onInstance('instance.users.manage', 404),
  'POST /api/admin/guests/:guestId/activate': onInstance('instance.users.manage', 404),
  'DELETE /api/admin/guests/:guestId': onInstance('instance.users.manage', 404),

  'GET /api/guest/me': guestOnly(),
  'PATCH /api/guest/me': guestOnly(),
  'GET /api/guest/items': guestOnly(),
  'GET /api/guest/tickets/:shareId': guestOnly(),
  'GET /api/guest/tickets/:shareId/comments': guestOnly(),
  'POST /api/guest/tickets/:shareId/comments': guestOnly(),
  'GET /api/guest/pages/:shareId': guestOnly(),
  'GET /api/guest/pages/:shareId/files/:fileId': guestOnly(),
}

/**
 * Ce que l'invité du monde reçoit sur les routes de sa surface, avec les paramètres de la matrice : `shareId` désigne
 * son partage du ticket ou de la page, les corps sont vides, les autres identifiants inconnus.
 */
export const GUEST_SURFACE: Record<string, number> = {
  'POST /api/auth/logout': 204,
  'GET /api/account/security': 200,
  'POST /api/account/password': 400,
  'POST /api/account/totp/start': 400,
  'POST /api/account/totp/confirm': 400,
  'POST /api/account/recovery-codes/regenerate': 400,
  'GET /api/account/sessions': 200,
  'POST /api/account/sessions/revoke-others': 200,
  'DELETE /api/account/sessions/:ref': 404,
  'GET /api/guest/me': 200,
  'PATCH /api/guest/me': 400,
  'GET /api/guest/items': 200,
  'GET /api/guest/tickets/:shareId': 200,
  'GET /api/guest/tickets/:shareId/comments': 200,
  'POST /api/guest/tickets/:shareId/comments': 400,
  'GET /api/guest/pages/:shareId': 200,
  'GET /api/guest/pages/:shareId/files/:fileId': 404,
}

/**
 * La réponse de l'invité sur chaque route : celle de l'anonyme sur une route ouverte ou interne (sa session n'y est
 * pas lue), celle de `GUEST_SURFACE` sur sa surface, 403 partout ailleurs.
 */
export const withGuest = (matrix: Record<string, Row>): Record<string, Row> =>
  Object.fromEntries(
    Object.entries(matrix).map(([route, row]) => [
      route,
      {
        ...row,
        expect: {
          ...row.expect,
          guest:
            row.kind === 'public' || row.kind === 'internal'
              ? row.expect.anonymous
              : (GUEST_SURFACE[route] ?? 403),
        },
      },
    ]),
  )
