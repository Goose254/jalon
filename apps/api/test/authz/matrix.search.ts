import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'

/*
 * Les lignes de la matrice pour la liste sur tous les projets, la recherche, les filtres enregistrés et les
 * notifications. Toutes sont ouvertes à tout compte actif : ce qu'elles servent est borné dans le dépôt par les projets
 * lisibles, jamais par un refus de la garde. Les corps vides et les identifiants inconnus sont voulus.
 */

const authenticated = (ok: number): Row => ({
  kind: 'authenticated',
  expect: Object.fromEntries(
    PERSONAS.map((persona) => [
      persona,
      persona === 'anonymous' || persona === 'deactivated' ? 401 : ok,
    ]),
  ) as Expectation,
})

export const SEARCH_ROWS: Record<string, Row> = {
  'GET /api/issues': authenticated(200),
  // Sans période, la requête du calendrier personnel est une 400.
  'GET /api/me/calendar': authenticated(400),
  'GET /api/me/calendar/export': authenticated(400),
  'GET /api/search': authenticated(400),

  'GET /api/filters': authenticated(200),
  'POST /api/filters': authenticated(400),
  'PATCH /api/filters/:id': authenticated(400),
  'DELETE /api/filters/:id': authenticated(404),

  'GET /api/notifications': authenticated(200),
  'GET /api/notifications/unread-count': authenticated(200),
  'POST /api/notifications/read-all': authenticated(200),
  'POST /api/notifications/:id/read': authenticated(404),
  'GET /api/account/notifications': authenticated(200),
  'PATCH /api/account/notifications': authenticated(400),
}
