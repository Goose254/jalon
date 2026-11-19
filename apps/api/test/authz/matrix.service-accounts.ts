import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * Les lignes de la matrice pour l'administration des comptes de service et de leurs jetons. Seul l'administrateur de
 * l'instance tient la clé : 401 sans session valable, 403 pour tout autre compte actif. Les identifiants inconnus et les
 * corps vides sont voulus, comme ailleurs : pour le porteur de la clé, la réponse est celle du gestionnaire.
 */

const HOLDERS: readonly Persona[] = ['instanceAdmin']

const manage = (ok: number): Row => ({
  kind: 'permission',
  key: 'instance.service_accounts.manage',
  expect: Object.fromEntries(
    PERSONAS.map((persona) => [
      persona,
      persona === 'anonymous' || persona === 'deactivated'
        ? 401
        : HOLDERS.includes(persona)
          ? ok
          : 403,
    ]),
  ) as Expectation,
})

export const SERVICE_ACCOUNT_ROWS: Record<string, Row> = {
  'GET /api/admin/service-accounts': manage(200),
  'GET /api/admin/service-accounts/grantable-roles': manage(200),
  'POST /api/admin/service-accounts': manage(400),
  'GET /api/admin/service-accounts/:id': manage(404),
  'PATCH /api/admin/service-accounts/:id': manage(400),
  'POST /api/admin/service-accounts/:id/deactivate': manage(404),
  'POST /api/admin/service-accounts/:id/reactivate': manage(404),
  'DELETE /api/admin/service-accounts/:id': manage(404),
  'GET /api/admin/service-accounts/:id/grants': manage(404),
  'POST /api/admin/service-accounts/:id/grants': manage(400),
  'DELETE /api/admin/service-accounts/:id/grants/:bindingId': manage(404),
  'GET /api/admin/service-accounts/:id/tokens': manage(404),
  'POST /api/admin/service-accounts/:id/tokens': manage(400),
  'DELETE /api/admin/service-accounts/:id/tokens/:tokenId': manage(404),
}
