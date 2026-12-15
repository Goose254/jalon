import { RoleRepo } from '../../src/authz/role.repo.js'
import { IssueWriteRepo } from '../../src/issues/issue-write.repo.js'
import { PageWriteRepo } from '../../src/pages/page-write.repo.js'
import { ProjectRepo } from '../../src/projects/project.repo.js'
import type { ProjectRecord } from '../../src/projects/project.repo.js'
import { SessionService } from '../../src/session/session.service.js'
import { SettingsService } from '../../src/settings/settings.service.js'
import { SpaceRepo } from '../../src/spaces/space.repo.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole, grantSpaceRole } from '../support/authz.js'
import { testOutbox } from '../support/outbox.js'

/** Les profils que la matrice enchaîne, de l'anonyme à l'administrateur de l'instance. */
export const PERSONAS = [
  'anonymous',
  'deactivated',
  'noGrant',
  'viewerA',
  'memberA',
  'leadA',
  'adminA',
  'adminB',
  'instanceAdmin',
  'groupMemberA',
  'projectCreator',
  'customAuditor',
  'customManagerA',
  'workflowManagerA',
  'customRolesManager',
  'spaceViewer',
  'spaceMember',
  'spaceAdmin',
  'spaceCreator',
  'guest',
] as const

export type Persona = (typeof PERSONAS)[number]

export type World = {
  projectA: ProjectRecord
  projectB: ProjectRecord
  /** Le premier ticket du projet A (`MXA-1`), déclaré par `memberA`. */
  issueA: { id: string; number: number }
  /** L'espace autonome du monde : `spaceViewer`, `spaceMember` et `spaceAdmin` y tiennent leur rôle. */
  spaceS: { id: string; key: string }
  /** Une page sans restriction de l'espace S, et une autre que la matrice archive puis restaure. */
  pageS: { id: string }
  pageToArchive: { id: string }
  /** Les partages vivants de l'invité du monde : le ticket du projet A (niveau commentaire) et la page de l'espace S. */
  guestShares: { ticket: string; page: string }
  userIds: Record<Exclude<Persona, 'anonymous'>, string>
  /** Cookie d'une session neuve du profil ; `undefined` pour l'anonyme. Chaque appel ouvre une session. */
  cookieOf: (persona: Persona) => Promise<string | undefined>
  cleanup: () => Promise<void>
}

const EMAIL_SUFFIX = '@matrix.example.test'
const PROJECT_KEYS = ['MXA', 'MXB']
const SPACE_KEYS = ['MXS']
const GROUP_NAME = 'matrix-group'
const CUSTOM_ROLE = 'matrix-auditor'
const MANAGER_ROLE = 'matrix-manager'
const ROLES_ROLE = 'matrix-roles'
const WORKFLOW_ROLE = 'matrix-workflow'

const purge = async (context: AccountsContext): Promise<void> => {
  const { prisma } = context
  await context.app.get(SettingsService).apply([{ key: 'guests.enabled', value: null }], null)
  await prisma.user.deleteMany({ where: { email: { endsWith: EMAIL_SUFFIX } } })
  await prisma.group.deleteMany({ where: { name: GROUP_NAME } })
  await prisma.space.deleteMany({ where: { key: { in: SPACE_KEYS } } })
  await prisma.project.deleteMany({ where: { key: { in: PROJECT_KEYS } } })
  await prisma.role.deleteMany({
    where: { slug: { in: [CUSTOM_ROLE, MANAGER_ROLE, ROLES_ROLE, WORKFLOW_ROLE] } },
  })
}

/**
 * Le monde de la matrice : deux projets, un compte par profil avec l'accord qui le définit, un groupe, un rôle
 * personnalisé d'une clé. Construit une fois pour tout le fichier ; les comptes n'ont ni mot de passe ni second
 * facteur, leurs sessions sont ouvertes directement.
 */
export const seedWorld = async (context: AccountsContext): Promise<World> => {
  const { prisma } = context
  await purge(context)
  const projects = new ProjectRepo(prisma)
  const projectA = await projects.create({ key: 'MXA', name: 'Projet A' })
  const projectB = await projects.create({ key: 'MXB', name: 'Projet B' })

  const userIds = {} as World['userIds']
  for (const persona of PERSONAS) {
    if (persona === 'anonymous') {
      continue
    }
    const user = await prisma.user.create({
      data: {
        email: `${persona}${EMAIL_SUFFIX}`,
        displayName: persona,
        kind: persona === 'guest' ? 'guest' : 'person',
        status: persona === 'deactivated' ? 'deactivated' : 'active',
      },
    })
    userIds[persona] = user.id
  }
  const as = (persona: Exclude<Persona, 'anonymous'>): { type: 'user'; id: string } => ({
    type: 'user',
    id: userIds[persona],
  })

  await grantRole(prisma, as('viewerA'), 'project-viewer', projectA.id)
  await grantRole(prisma, as('memberA'), 'project-member', projectA.id)
  await grantRole(prisma, as('leadA'), 'project-lead', projectA.id)
  await grantRole(prisma, as('adminA'), 'project-admin', projectA.id)
  await grantRole(prisma, as('adminB'), 'project-admin', projectB.id)
  await grantRole(prisma, as('instanceAdmin'), 'instance-admin')
  await grantRole(prisma, as('projectCreator'), 'project-creator')
  // Le profil désactivé garde ses accords : seule son état doit le refuser.
  await grantRole(prisma, as('deactivated'), 'instance-admin')

  const group = await prisma.group.create({ data: { name: GROUP_NAME } })
  await prisma.groupMember.create({ data: { groupId: group.id, userId: userIds.groupMemberA } })
  await grantRole(prisma, { type: 'group', id: group.id }, 'project-member', projectA.id)

  await new RoleRepo(prisma).createCustom({
    slug: CUSTOM_ROLE,
    name: 'Auditeur',
    scope: 'instance',
    keys: ['instance.audit.read'],
  })
  await grantRole(prisma, as('customAuditor'), CUSTOM_ROLE)

  // Un rôle de projet qui gère les membres sans rien d'autre, et un rôle d'instance qui gère les rôles sans le reste.
  await new RoleRepo(prisma).createCustom({
    slug: MANAGER_ROLE,
    name: 'Gestionnaire de membres',
    scope: 'project',
    keys: ['project.read', 'project.members.manage'],
  })
  await grantRole(prisma, as('customManagerA'), MANAGER_ROLE, projectA.id)
  await new RoleRepo(prisma).createCustom({
    slug: WORKFLOW_ROLE,
    name: 'Gestionnaire du workflow',
    scope: 'project',
    keys: ['project.read', 'project.workflow.manage'],
  })
  await grantRole(prisma, as('workflowManagerA'), WORKFLOW_ROLE, projectA.id)
  await new RoleRepo(prisma).createCustom({
    slug: ROLES_ROLE,
    name: 'Gestionnaire de rôles',
    scope: 'instance',
    keys: ['instance.roles.manage'],
  })
  await grantRole(prisma, as('customRolesManager'), ROLES_ROLE)

  const type = await prisma.issueType.findFirstOrThrow({
    where: { projectId: projectA.id, isEpic: false },
  })
  const created = await new IssueWriteRepo(testOutbox(prisma)).create(projectA.id, {
    typeId: type.id,
    title: 'Ticket de la matrice',
    description: null,
    priority: 'medium',
    assigneeId: null,
    parentId: null,
    dueDate: null,
    labels: [],
    reporterId: userIds.memberA,
  })
  if (created.kind !== 'created') {
    throw new Error('Le ticket du monde de la matrice doit se créer.')
  }

  await grantRole(prisma, as('spaceCreator'), 'space-creator')
  const space = await new SpaceRepo(prisma).createWithAdmin(
    { key: 'MXS', name: 'Espace S' },
    userIds.spaceAdmin,
  )
  if (space === null) {
    throw new Error("L'espace du monde de la matrice doit se créer.")
  }
  await grantSpaceRole(prisma, as('spaceViewer'), 'space-viewer', space.id)
  await grantSpaceRole(prisma, as('spaceMember'), 'space-member', space.id)
  const pages = new PageWriteRepo(prisma, testOutbox(prisma))
  const pageIds: string[] = []
  for (const title of ['Page de la matrice', 'Page archivée par la matrice']) {
    const page = await pages.create(
      space.id,
      { title, parentId: null, authorId: userIds.spaceAdmin },
      { at: 'bottom' },
    )
    if (page.kind !== 'created') {
      throw new Error('Les pages du monde de la matrice doivent se créer.')
    }
    pageIds.push(page.id)
  }

  // L'invité du monde : instance, projet A et espace S ouverts aux invités, un partage du ticket et un de la page.
  await context.app.get(SettingsService).apply([{ key: 'guests.enabled', value: true }], null)
  await prisma.project.update({ where: { id: projectA.id }, data: { guestsEnabled: true } })
  await prisma.space.update({ where: { id: space.id }, data: { guestsEnabled: true } })
  await prisma.guestScope.createMany({
    data: [
      { guestId: userIds.guest, projectId: projectA.id },
      { guestId: userIds.guest, spaceId: space.id },
    ],
  })
  const ticketShare = await prisma.guestShare.create({
    data: {
      guestId: userIds.guest,
      issueId: created.issue.id,
      projectId: projectA.id,
      level: 'comment',
    },
  })
  const pageShare = await prisma.guestShare.create({
    data: {
      guestId: userIds.guest,
      pageId: pageIds[0] as string,
      spaceId: space.id,
      level: 'read',
    },
  })

  const sessions = context.app.get(SessionService)

  return {
    projectA,
    projectB,
    issueA: { id: created.issue.id, number: created.issue.number },
    spaceS: { id: space.id, key: space.key },
    pageS: { id: pageIds[0] as string },
    pageToArchive: { id: pageIds[1] as string },
    guestShares: { ticket: ticketShare.id, page: pageShare.id },
    userIds,
    cookieOf: async (persona) => {
      if (persona === 'anonymous') {
        return undefined
      }
      const id = await sessions.create({
        userId: userIds[persona],
        ip: null,
        userAgent: null,
        method: 'local',
        ...(persona === 'guest' ? { guest: true } : {}),
      })

      return `jalon_sid=${id}`
    },
    cleanup: () => purge(context),
  }
}
