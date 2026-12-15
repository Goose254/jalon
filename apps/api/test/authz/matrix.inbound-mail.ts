import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * Les lignes de la matrice pour le courriel entrant. La section de l'instance suit les autres réglages de l'instance :
 * seul l'administrateur de l'instance tient `instance.settings.manage`. Les réglages d'un projet sont réservés au rôle
 * qui tient `project.mail.manage` (l'administrateur du projet A) : les autres lecteurs du projet reçoivent 403, qui ne
 * le lit pas 404. Aucune route n'est publique : le courrier arrive par une relève IMAP, jamais par une requête.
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

const expectation = (answer: (persona: Persona) => number): Expectation =>
  Object.fromEntries(PERSONAS.map((persona) => [persona, answer(persona)])) as Expectation

const signedOut = (persona: Persona): boolean =>
  persona === 'anonymous' || persona === 'deactivated'

const instance = (ok: number): Row => ({
  kind: 'permission',
  key: 'instance.settings.manage',
  expect: expectation((persona) =>
    signedOut(persona) ? 401 : persona === 'instanceAdmin' ? ok : 403,
  ),
})

const project = (ok: number): Row => ({
  kind: 'permission',
  key: 'project.mail.manage',
  expect: expectation((persona) =>
    signedOut(persona)
      ? 401
      : persona === 'adminA'
        ? ok
        : READERS_OF_A.includes(persona)
          ? 403
          : 404,
  ),
})

export const INBOUND_MAIL_ROWS: Record<string, Row> = {
  'GET /api/admin/inbound-mail': instance(200),
  'PUT /api/admin/inbound-mail': instance(400),
  'POST /api/admin/inbound-mail/test': instance(200),
  'GET /api/admin/inbound-mail/log': instance(200),
  'GET /api/projects/:projectId/mail': project(200),
  'PUT /api/projects/:projectId/mail': project(400),
  'POST /api/projects/:projectId/mail/regenerate': project(200),
}
