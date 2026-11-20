import type { PermissionKey } from '@jalon/shared'

import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * Les lignes de la matrice pour le contenu des tickets : commentaires, pièces jointes, liens et observateurs. Les
 * mêmes règles que `matrix.ts` : 404 pour qui ne lit pas le projet A, 403 pour qui le lit sans la clé, la réponse du
 * gestionnaire sinon (400 pour un corps vide ou non multipart, 404 pour un identifiant inconnu).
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

/** Profils qui commentent et joignent des fichiers sur le projet A. */
const CONTRIBUTORS: readonly Persona[] = ['memberA', 'leadA', 'adminA', 'groupMemberA']

const expectation = (answer: (persona: Persona) => number): Expectation =>
  Object.fromEntries(PERSONAS.map((persona) => [persona, answer(persona)])) as Expectation

/** Route de projet : `ok` pour les porteurs, 403 pour les autres lecteurs, 404 pour qui ne lit pas le projet. */
const row = (key: PermissionKey, holders: readonly Persona[], ok: number): Row => ({
  kind: 'permission',
  key,
  expect: expectation((persona) =>
    persona === 'anonymous' || persona === 'deactivated'
      ? 401
      : holders.includes(persona)
        ? ok
        : READERS_OF_A.includes(persona)
          ? 403
          : 404,
  ),
})

const reading = (ok: number): Row => row('project.read', READERS_OF_A, ok)

const ISSUE = '/api/projects/:projectId/issues/:number'
const COMMENTS = '/api/projects/:projectId/issues/:number/comments'
const ATTACHMENTS = '/api/projects/:projectId/issues/:number/attachments'
const LINKS = '/api/projects/:projectId/issues/:number/links'
const WATCHERS = '/api/projects/:projectId/issues/:number/watchers'

export const CONTENT_MATRIX: Record<string, Row> = {
  [`GET ${COMMENTS}`]: reading(200),
  [`POST ${COMMENTS}`]: row('issue.comment', CONTRIBUTORS, 400),
  [`PATCH ${COMMENTS}/:commentId`]: row('issue.comment', CONTRIBUTORS, 400),
  // Les droits de la suppression se décident dans le service : un numéro de ticket absent répond 404 à tout lecteur.
  [`DELETE ${COMMENTS}/:commentId`]: reading(404),

  [`GET ${ATTACHMENTS}`]: reading(200),
  // Le corps de la matrice est du JSON : un porteur de la clé reçoit 400, faute d'un envoi multipart.
  [`POST ${ATTACHMENTS}`]: row('issue.attach', CONTRIBUTORS, 400),
  [`GET ${ATTACHMENTS}/:attachmentId/content`]: reading(404),
  [`DELETE ${ATTACHMENTS}/:attachmentId`]: reading(404),

  [`GET ${LINKS}`]: reading(200),
  [`POST ${LINKS}`]: reading(400),
  [`DELETE ${LINKS}/:linkId`]: reading(404),

  [`GET ${ISSUE}/mentioned-in`]: reading(200),
  [`GET ${ISSUE}/references`]: reading(200),

  [`GET ${WATCHERS}`]: reading(200),
  // Sans compte dans le corps, l'appelant s'ajoute lui-même.
  [`POST ${WATCHERS}`]: reading(200),
  [`DELETE ${WATCHERS}/:userId`]: reading(404),
}
