import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'

/*
 * Les lignes de la matrice pour les réglages de l'instance et l'installation. Seul l'administrateur de l'instance tient
 * `instance.settings.manage` : 401 sans session valable, 403 pour tout autre compte actif. Les routes de l'installation
 * répondent 404 à tout le monde : le monde de test a un administrateur, donc l'installation est finie, et sans jeton elles
 * ne laissent rien deviner. Les corps vides sont voulus : pour le porteur de la clé, la réponse est celle du gestionnaire.
 */

const expectation = (answer: (persona: (typeof PERSONAS)[number]) => number): Expectation =>
  Object.fromEntries(PERSONAS.map((persona) => [persona, answer(persona)])) as Expectation

const manage = (ok: number): Row => ({
  kind: 'permission',
  key: 'instance.settings.manage',
  expect: expectation((persona) =>
    persona === 'anonymous' || persona === 'deactivated'
      ? 401
      : persona === 'instanceAdmin'
        ? ok
        : 403,
  ),
})

const open = (status: number): Row => ({ kind: 'public', expect: expectation(() => status) })

export const SETTINGS_ROWS: Record<string, Row> = {
  'GET /api/admin/settings': manage(200),
  'PUT /api/admin/settings/general': manage(400),
  'PUT /api/admin/settings/mail': manage(400),
  'DELETE /api/admin/settings/mail': manage(204),
  'POST /api/admin/settings/mail/test': manage(200),
  'PUT /api/admin/settings/sso': manage(400),
  'DELETE /api/admin/settings/sso': manage(204),
  'POST /api/admin/settings/sso/test': manage(200),
  'GET /api/instance': open(200),
  'GET /api/setup/state': open(404),
  'PUT /api/setup/instance': open(404),
  'PUT /api/setup/mail': open(404),
  'POST /api/setup/mail/test': open(404),
  'POST /api/setup/administrator': open(404),
}
