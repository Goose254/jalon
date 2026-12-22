import type { PermissionKey } from '@jalon/shared'

import { AUTOMATION_ROWS } from './matrix.automation.js'
import { CONTENT_MATRIX } from './matrix.content.js'
import { DOCUMENT_ROWS } from './matrix.documents.js'
import { FIELD_ROWS } from './matrix.fields.js'
import { GITLAB_ROWS } from './matrix.gitlab.js'
import { GUEST_ROWS, withGuest } from './matrix.guests.js'
import { INBOUND_MAIL_ROWS } from './matrix.inbound-mail.js'
import { OAUTH_ROWS } from './matrix.oauth.js'
import { OVERVIEW_ROWS } from './matrix.overview.js'
import { PLANNING_ROWS } from './matrix.planning.js'
import { RECURRENCE_ROWS } from './matrix.recurrence.js'
import { SEARCH_ROWS } from './matrix.search.js'
import { SERVICE_ACCOUNT_ROWS } from './matrix.service-accounts.js'
import { SETTINGS_ROWS } from './matrix.settings.js'
import { TEMPLATE_ROWS } from './matrix.templates.js'
import { TIME_ROWS } from './matrix.time.js'
import { WEBHOOK_ROWS } from './matrix.webhooks.js'
import { PERSONAS } from './world.js'
import type { Persona } from './world.js'

/*
 * La matrice : une ligne par route du manifeste, qui dit ce que chaque profil doit recevoir. Les réponses sont
 * écrites ici, jamais calculées depuis le code : une clé qui change de porteur doit changer cette table.
 * Les routes des comptes n'ont ni identifiant ni corps valides à dessein : pour un profil admis, la réponse est
 * celle du gestionnaire (404 pour un identifiant inconnu, 400 pour un corps vide), jamais un refus de la garde.
 */

export type Expectation = Record<Persona, number>

export type Row = {
  kind: 'public' | 'authenticated' | 'internal' | 'permission'
  /** Clé de la route pour une ligne `permission` : doit être celle du marqueur. */
  key?: PermissionKey
  expect: Expectation
}

type InstanceKey = Extract<PermissionKey, `instance.${string}`>
type ProjectRouteKey =
  | 'project.read'
  | 'project.settings.manage'
  | 'project.members.manage'
  | 'project.archive'
  | 'project.workflow.manage'
  | 'issue.create'
  | 'issue.transition'
  | 'issue.delete'
  | 'issue.move'
  | 'issue.archive'

/** Profils qui tiennent chaque clé d'instance. */
const INSTANCE_HOLDERS: Record<InstanceKey, readonly Persona[]> = {
  'instance.users.manage': ['instanceAdmin'],
  'instance.roles.manage': ['instanceAdmin', 'customRolesManager'],
  'instance.groups.manage': ['instanceAdmin'],
  'instance.audit.read': ['instanceAdmin', 'customAuditor'],
  'instance.projects.create': ['instanceAdmin', 'projectCreator'],
  'instance.projects.administer': ['instanceAdmin'],
  'instance.integrations.manage': ['instanceAdmin'],
  'instance.service_accounts.manage': ['instanceAdmin'],
  'instance.spaces.create': ['instanceAdmin', 'spaceCreator'],
  'instance.settings.manage': ['instanceAdmin'],
}

/** Profils qui lisent le projet A : les autres ne savent pas qu'il existe. */
const READERS_OF_A: readonly Persona[] = [
  'viewerA',
  'memberA',
  'leadA',
  'adminA',
  'groupMemberA',
  'customManagerA',
  'workflowManagerA',
]

/** Profils qui tiennent chaque clé sur le projet A. */
const PROJECT_HOLDERS: Record<ProjectRouteKey, readonly Persona[]> = {
  'project.read': READERS_OF_A,
  'project.settings.manage': ['adminA'],
  'project.members.manage': ['adminA', 'customManagerA'],
  'project.archive': ['adminA'],
  'project.workflow.manage': ['adminA', 'workflowManagerA'],
  'issue.create': ['memberA', 'leadA', 'adminA', 'groupMemberA'],
  'issue.transition': ['memberA', 'leadA', 'adminA', 'groupMemberA'],
  'issue.delete': ['adminA'],
  'issue.move': ['leadA', 'adminA'],
  'issue.archive': ['leadA', 'adminA'],
}

const expectation = (answer: (persona: Persona) => number): Expectation =>
  Object.fromEntries(PERSONAS.map((persona) => [persona, answer(persona)])) as Expectation

const withSession = (persona: Persona, answer: number): number =>
  persona === 'anonymous' || persona === 'deactivated' ? 401 : answer

/** Route ouverte : la réponse ne dépend pas du profil. */
const open = (status: number): Row => ({ kind: 'public', expect: expectation(() => status) })

const internal = (status: number): Row => ({ kind: 'internal', expect: expectation(() => status) })

/** Route de tout compte actif : 401 sans session valable, `ok` ensuite. */
const authenticated = (ok: number): Row => ({
  kind: 'authenticated',
  expect: expectation((persona) => withSession(persona, ok)),
})

/**
 * Route ouverte à toute session mais dont la réponse est réservée à certains profils : 401 sans session
 * valable, `ok` pour les profils admis, 403 pour les autres.
 */
const restricted = (allowed: readonly Persona[], ok: number): Row => ({
  kind: 'authenticated',
  expect: expectation((persona) => withSession(persona, allowed.includes(persona) ? ok : 403)),
})

/** Route d'instance : 401 sans session valable, `ok` pour les porteurs de la clé, 403 pour les autres. */
const instanceKey = (key: InstanceKey, ok: number): Row => ({
  kind: 'permission',
  key,
  expect: expectation((persona) =>
    withSession(persona, INSTANCE_HOLDERS[key].includes(persona) ? ok : 403),
  ),
})

/** Route de projet (le projet A) : 404 pour qui ne le lit pas, 403 pour qui le lit sans la clé. */
const projectKey = (key: ProjectRouteKey, ok: number): Row =>
  projectRow(key, PROJECT_HOLDERS[key], ok)

/** Comme `projectKey`, pour une route que son service réserve à d'autres porteurs que ceux de la clé du marqueur. */
const projectRow = (key: ProjectRouteKey, holders: readonly Persona[], ok: number): Row => ({
  kind: 'permission',
  key,
  expect: expectation((persona) =>
    withSession(
      persona,
      holders.includes(persona) ? ok : READERS_OF_A.includes(persona) ? 403 : 404,
    ),
  ),
})

/** Route sans projet dans le chemin qui sert un contenu du projet A : 404 pour qui ne le lit pas. */
const readerOfA = (ok: number): Row => ({
  kind: 'authenticated',
  expect: expectation((persona) => withSession(persona, READERS_OF_A.includes(persona) ? ok : 404)),
})

const USERS = 'instance.users.manage'
const ROLES = 'instance.roles.manage'
const GROUPS = 'instance.groups.manage'
const ADMINISTER = 'instance.projects.administer'
const WORKFLOW = 'project.workflow.manage'

/** Profils qui lisent l'annuaire : une clé d'instance de gestion, ou la gestion des membres d'un projet. */
const DIRECTORY_USERS: readonly Persona[] = [
  'instanceAdmin',
  'projectCreator',
  'customRolesManager',
  'adminA',
  'adminB',
  'customManagerA',
]

export const MATRIX: Record<string, Row> = withGuest({
  ...CONTENT_MATRIX,

  // Accès invité : lignes dans matrix.guests.ts, qui pose aussi la réponse de l'invité sur toutes les routes.
  ...GUEST_ROWS,

  'GET /healthz': internal(200),

  'GET /api/auth/me': authenticated(200),
  'POST /api/auth/logout': authenticated(204),
  'GET /api/auth/invitations/:token': open(404),
  'POST /api/auth/invitations/:token/password': open(400),
  'POST /api/auth/enrollment/totp/start': open(401),
  'POST /api/auth/enrollment/totp/confirm': open(400),
  'POST /api/auth/enrollment/passkey/options': open(401),
  'POST /api/auth/enrollment/passkey/verify': open(400),
  'POST /api/auth/enrollment/complete': open(400),
  'POST /api/auth/login': open(400),
  'POST /api/auth/login/totp': open(400),
  'POST /api/auth/login/recovery': open(400),
  'POST /api/auth/login/passkey/options': open(401),
  'POST /api/auth/login/passkey/verify': open(400),
  'GET /api/auth/methods': open(200),
  // Sans MONITORING_TOKEN, ce que les tests n'ont pas, la route de supervision répond 404 à tout le monde.
  'GET /api/monitoring/health': open(404),
  'GET /api/auth/oidc/start': open(404),
  'GET /api/auth/oidc/callback': open(404),

  'GET /api/account/passkeys': authenticated(200),
  'POST /api/account/passkeys/options': authenticated(400),
  'POST /api/account/passkeys/verify': authenticated(400),
  'DELETE /api/account/passkeys/:id': authenticated(400),
  'PATCH /api/account/passkeys/:id': authenticated(400),
  'GET /api/account/identity': authenticated(200),
  'POST /api/account/identity/link': authenticated(400),
  'POST /api/account/identity/reauth': authenticated(404),
  'DELETE /api/account/identity': authenticated(400),
  'GET /api/account/security': authenticated(200),
  'GET /api/account/profile': authenticated(200),
  'PATCH /api/account/profile': authenticated(400),
  'PUT /api/account/avatar': authenticated(400),
  'PUT /api/account/avatar/image': authenticated(400),
  'DELETE /api/account/avatar': authenticated(204),
  'GET /api/avatars/:userId': authenticated(404),
  'POST /api/account/email/change': authenticated(400),
  'POST /api/account/email/confirm': authenticated(400),
  'GET /api/account/preferences': authenticated(200),
  'PATCH /api/account/preferences': authenticated(400),
  'POST /api/account/password': authenticated(400),
  'POST /api/account/totp/start': authenticated(400),
  'POST /api/account/totp/confirm': authenticated(400),
  'DELETE /api/account/totp': authenticated(400),
  'POST /api/account/recovery-codes/regenerate': authenticated(400),
  'GET /api/account/sessions': authenticated(200),
  'POST /api/account/sessions/revoke-others': authenticated(200),
  'DELETE /api/account/sessions/:ref': authenticated(404),

  'GET /api/admin/users': instanceKey(USERS, 200),
  'GET /api/admin/users/:id': instanceKey(USERS, 404),
  'PATCH /api/admin/users/:id': instanceKey(USERS, 400),
  'PATCH /api/admin/users/:id/profile': instanceKey(USERS, 400),
  'DELETE /api/admin/users/:id/avatar': instanceKey(USERS, 404),
  'POST /api/admin/users/:id/deactivate': instanceKey(USERS, 404),
  'POST /api/admin/users/:id/reactivate': instanceKey(USERS, 404),
  'POST /api/admin/users/:id/reset-link': instanceKey(USERS, 404),
  'POST /api/admin/users/:id/sessions/revoke-all': instanceKey(USERS, 404),
  'DELETE /api/admin/users/:id/sessions/:ref': instanceKey(USERS, 404),
  'POST /api/admin/invitations': instanceKey(USERS, 400),
  'POST /api/admin/invitations/:id/renew': instanceKey(USERS, 404),
  'DELETE /api/admin/invitations/:id': instanceKey(USERS, 404),
  'GET /api/admin/access-requests': instanceKey(USERS, 200),
  'POST /api/admin/access-requests/:id/approve': instanceKey(USERS, 404),
  'POST /api/admin/access-requests/:id/refuse': instanceKey(USERS, 404),
  'GET /api/admin/audit-events': instanceKey('instance.audit.read', 200),

  'POST /api/projects': instanceKey('instance.projects.create', 400),
  'GET /api/projects': authenticated(200),
  'GET /api/projects/:projectId': projectKey('project.read', 200),
  'PATCH /api/projects/:projectId': projectKey('project.settings.manage', 400),
  'POST /api/projects/:projectId/archive': projectKey('project.archive', 200),
  'POST /api/projects/:projectId/restore': projectKey('project.archive', 200),
  'GET /api/projects/:projectId/members': projectKey('project.read', 200),
  'POST /api/projects/:projectId/members': projectKey('project.members.manage', 400),
  'PATCH /api/projects/:projectId/members/:bindingId': projectKey('project.members.manage', 400),
  'DELETE /api/projects/:projectId/members/:bindingId': projectKey('project.members.manage', 404),
  'GET /api/projects/:projectId/people': projectKey('project.read', 200),
  // Marqueur de lecture ; le service réserve la liste à qui gère les membres ou le workflow.
  'GET /api/projects/:projectId/roles': projectRow(
    'project.read',
    [...PROJECT_HOLDERS['project.members.manage'], ...PROJECT_HOLDERS['project.workflow.manage']],
    200,
  ),

  // Tickets : la lecture suit le projet ; la modification se décide dans le service (corps vide : 400 pour un lecteur).
  'GET /api/issues/:key': readerOfA(200),
  'GET /api/projects/:projectId/issues': projectKey('project.read', 200),
  'POST /api/projects/:projectId/issues': projectKey('issue.create', 400),
  'GET /api/projects/:projectId/issues/:number': projectKey('project.read', 200),
  'PATCH /api/projects/:projectId/issues/:number': projectKey('project.read', 400),
  'DELETE /api/projects/:projectId/issues/:number': projectKey('issue.delete', 404),
  'POST /api/projects/:projectId/issues/bulk': projectKey('project.read', 400),
  'POST /api/projects/:projectId/issues/bulk/archive-done': projectKey('issue.archive', 200),
  'POST /api/projects/:projectId/issues/:number/archive': projectKey('issue.archive', 409),
  'POST /api/projects/:projectId/issues/:number/restore': projectKey('issue.archive', 409),
  'POST /api/projects/:projectId/issues/:number/clone': projectKey('issue.create', 400),
  'POST /api/projects/:projectId/issues/:number/move': projectKey('issue.move', 400),
  'POST /api/projects/:projectId/issues/:number/move/preview': projectKey('issue.move', 400),
  'GET /api/projects/:projectId/exports/issues': projectKey('project.read', 200),
  'GET /api/projects/:projectId/issues/:number/transitions': projectKey('project.read', 200),
  'POST /api/projects/:projectId/issues/:number/transitions': projectKey('issue.transition', 400),
  'GET /api/projects/:projectId/issues/:number/history': projectKey('project.read', 200),

  'GET /api/projects/:projectId/workflow': projectKey('project.read', 200),
  'POST /api/projects/:projectId/workflow/statuses': projectKey(WORKFLOW, 400),
  'PATCH /api/projects/:projectId/workflow/statuses/:statusId': projectKey(WORKFLOW, 400),
  'DELETE /api/projects/:projectId/workflow/statuses/:statusId': projectKey(WORKFLOW, 404),
  'PUT /api/projects/:projectId/workflow/auto-archive': projectKey(WORKFLOW, 400),
  'POST /api/projects/:projectId/workflow/transitions': projectKey(WORKFLOW, 400),
  'PATCH /api/projects/:projectId/workflow/transitions/:transitionId': projectKey(WORKFLOW, 400),
  'DELETE /api/projects/:projectId/workflow/transitions/:transitionId': projectKey(WORKFLOW, 404),
  'POST /api/projects/:projectId/workflow/types': projectKey(WORKFLOW, 400),
  'PATCH /api/projects/:projectId/workflow/types/:typeId': projectKey(WORKFLOW, 400),
  'DELETE /api/projects/:projectId/workflow/types/:typeId': projectKey(WORKFLOW, 404),

  // Champs personnalisés : lignes dans matrix.fields.ts.
  ...FIELD_ROWS,

  // Modèles de ticket : lignes dans matrix.templates.ts.
  ...TEMPLATE_ROWS,

  // Suivi du temps : lignes dans matrix.time.ts.
  ...TIME_ROWS,

  // Règles d'automatisation : lignes dans matrix.automation.ts.
  ...AUTOMATION_ROWS,

  // Tickets récurrents : lignes dans matrix.recurrence.ts.
  ...RECURRENCE_ROWS,

  // Courriel entrant : lignes dans matrix.inbound-mail.ts.
  ...INBOUND_MAIL_ROWS,

  // Classement, backlog, tableau, sprints, versions, epics et feuille de route : lignes dans matrix.planning.ts.
  ...PLANNING_ROWS,

  // Liste sur tous les projets, recherche, filtres enregistrés, notifications : lignes dans matrix.search.ts.
  ...SEARCH_ROWS,

  // Lien avec GitLab : connexions, liens, règles, développement des tickets : lignes dans matrix.gitlab.ts.
  ...GITLAB_ROWS,

  // Webhooks sortants : destinations autorisées, webhooks de projet et livraisons : lignes dans matrix.webhooks.ts.
  ...WEBHOOK_ROWS,

  // Espaces documentaires et pages : lignes dans matrix.documents.ts.
  ...DOCUMENT_ROWS,

  // Comptes de service et jetons d'API : lignes dans matrix.service-accounts.ts.
  ...SERVICE_ACCOUNT_ROWS,

  // Réglages de l'instance, installation et informations publiques : lignes dans matrix.settings.ts.
  ...SETTINGS_ROWS,
  ...OAUTH_ROWS,
  ...OVERVIEW_ROWS,

  'GET /api/admin/projects': instanceKey(ADMINISTER, 200),
  'POST /api/admin/projects/:projectId/self-grant': instanceKey(ADMINISTER, 400),
  'GET /api/admin/roles': instanceKey(ROLES, 200),
  'POST /api/admin/roles': instanceKey(ROLES, 400),
  'PATCH /api/admin/roles/:id': instanceKey(ROLES, 400),
  'DELETE /api/admin/roles/:id': instanceKey(ROLES, 404),
  'GET /api/admin/permissions': instanceKey(ROLES, 200),
  'GET /api/admin/groups': instanceKey(GROUPS, 200),
  'POST /api/admin/groups': instanceKey(GROUPS, 400),
  'GET /api/admin/groups/:id': instanceKey(GROUPS, 404),
  'PATCH /api/admin/groups/:id': instanceKey(GROUPS, 400),
  'DELETE /api/admin/groups/:id': instanceKey(GROUPS, 404),
  'POST /api/admin/groups/:id/members': instanceKey(GROUPS, 400),
  'DELETE /api/admin/groups/:id/members/:userId': instanceKey(GROUPS, 404),
  'GET /api/admin/grants': instanceKey(ROLES, 200),
  'POST /api/admin/grants': instanceKey(ROLES, 400),
  'DELETE /api/admin/grants/:bindingId': instanceKey(ROLES, 404),

  // L'annuaire est réservé aux profils qui détiennent une clé qui en a besoin.
  'GET /api/directory/users': restricted(DIRECTORY_USERS, 200),
  'GET /api/directory/groups': restricted(DIRECTORY_USERS, 200),
})
