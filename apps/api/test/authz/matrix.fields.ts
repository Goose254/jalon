import type { Expectation, Row } from './matrix.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * Les lignes de la matrice pour les champs personnalisés d'un projet. La lecture suit le projet ; la gestion est
 * réservée au rôle qui tient `project.fields.manage` (l'administrateur du projet A). Les corps vides et les
 * identifiants inconnus sont voulus : un profil admis reçoit la réponse du gestionnaire, jamais un refus de la garde.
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

const rowFor = (
  key: 'project.read' | 'project.fields.manage',
  holders: readonly Persona[],
  ok: number,
): Row => ({
  kind: 'permission',
  key,
  expect: Object.fromEntries(
    PERSONAS.map((persona) => [
      persona,
      persona === 'anonymous' || persona === 'deactivated'
        ? 401
        : holders.includes(persona)
          ? ok
          : READERS_OF_A.includes(persona)
            ? 403
            : 404,
    ]),
  ) as Expectation,
})

const read = (ok: number): Row => rowFor('project.read', READERS_OF_A, ok)
const manage = (ok: number): Row => rowFor('project.fields.manage', MANAGERS_OF_A, ok)

const FIELDS = 'projects/:projectId/fields'

export const FIELD_ROWS: Record<string, Row> = {
  [`GET /api/${FIELDS}`]: read(200),
  [`POST /api/${FIELDS}`]: manage(400),
  [`PUT /api/${FIELDS}/order`]: manage(400),
  [`PATCH /api/${FIELDS}/:fieldId`]: manage(400),
  [`POST /api/${FIELDS}/:fieldId/archive`]: manage(404),
  [`POST /api/${FIELDS}/:fieldId/restore`]: manage(404),
  [`DELETE /api/${FIELDS}/:fieldId`]: manage(404),
  [`POST /api/${FIELDS}/:fieldId/options`]: manage(400),
  [`PUT /api/${FIELDS}/:fieldId/options/order`]: manage(400),
  [`PATCH /api/${FIELDS}/:fieldId/options/:optionId`]: manage(400),
  [`POST /api/${FIELDS}/:fieldId/options/:optionId/archive`]: manage(404),
  [`POST /api/${FIELDS}/:fieldId/options/:optionId/restore`]: manage(404),
  [`DELETE /api/${FIELDS}/:fieldId/options/:optionId`]: manage(404),
}
