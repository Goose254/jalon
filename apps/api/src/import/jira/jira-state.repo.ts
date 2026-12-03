// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { ExistingProject } from './jira-types.js'
import { PrismaService } from '../../database/prisma.service.js'
import { DEFAULT_STATUSES, DEFAULT_TYPES } from '../../workflow/workflow.defaults.js'

type RefRow = { external_id: string; entity_id: string }

/** Lectures de l'import : les comptes visés par le fichier de correspondance, et l'état d'un projet de la même clé. */
@Injectable()
export class JiraStateRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Identifiant d'utilisateur par adresse (minuscules), quel que soit le statut du compte. */
  async userIdsByEmail(emails: readonly string[]): Promise<Map<string, string>> {
    const users = await this.prisma.user.findMany({
      where: { email: { in: [...emails] } },
      select: { id: true, email: true },
    })

    return new Map(users.map((user) => [user.email.toLowerCase(), user.id]))
  }

  /** Les clés des projets déjà importés depuis cette source : un lien vers l'un de leurs tickets reste valable. */
  async importedProjectKeys(source: string): Promise<Set<string>> {
    const rows = await this.prisma.$queryRaw<{ key: string }[]>`
      SELECT p.key FROM external_ref r JOIN project p ON p.id = r.entity_id
      WHERE r.source = ${source} AND r.kind = 'project'`

    return new Set(rows.map((row) => row.key))
  }

  /** Le workflow que reçoit un projet neuf : les types et statuts par défaut, pas encore créés. */
  defaultTargets(): Pick<ExistingTargets, 'types' | 'statuses'> {
    return {
      types: DEFAULT_TYPES.map((type) => ({
        id: null,
        name: type.name,
        isEpic: type.isEpic,
        isSubtask: type.isSubtask,
      })),
      statuses: DEFAULT_STATUSES.map((status) => ({
        id: null,
        name: status.name,
        category: status.category,
      })),
    }
  }

  /** L'état du projet qui porte déjà cette clé dans Jalon, ou `null`. `jiraProjectId` dit s'il vient de cette source. */
  async findProject(
    source: string,
    key: string,
    jiraProjectId: string,
  ): Promise<ExistingProject | null> {
    const project = await this.prisma.project.findUnique({ where: { key }, select: { id: true } })
    if (project === null) {
      return null
    }
    const own = await this.prisma.externalRef.findUnique({
      where: { source_kind_externalId: { source, kind: 'project', externalId: jiraProjectId } },
      select: { entityId: true },
    })
    const [types, statuses, issues, activeFields] = await Promise.all([
      this.prisma.issueType.findMany({
        where: { projectId: project.id },
        select: { id: true, name: true, isEpic: true, isSubtask: true },
      }),
      this.prisma.issueStatus.findMany({
        where: { projectId: project.id },
        select: { id: true, name: true, category: true },
      }),
      this.prisma.issue.findMany({
        where: { projectId: project.id },
        select: { id: true, number: true },
      }),
      this.prisma.customField.count({ where: { projectId: project.id, archived: false } }),
    ])
    const fromThisSource = own?.entityId === project.id

    return {
      id: project.id,
      fromThisSource,
      types,
      statuses,
      numbers: new Map(issues.map((issue) => [issue.number, issue.id])),
      imported: fromThisSource ? await this.importedRefs(source, project.id) : emptyRefs(),
      activeFields,
    }
  }

  /** Les références dont l'entité existe encore dans ce projet : une ligne d'une entité supprimée ne compte pas. */
  private async importedRefs(
    source: string,
    projectId: string,
  ): Promise<ExistingProject['imported']> {
    const issues = await this.prisma.$queryRaw<RefRow[]>`
      SELECT r.external_id, r.entity_id FROM external_ref r JOIN issue i ON i.id = r.entity_id
      WHERE r.source = ${source} AND r.kind = 'issue' AND i.project_id = ${projectId}::uuid`
    const comments = await this.prisma.$queryRaw<RefRow[]>`
      SELECT r.external_id, r.entity_id FROM external_ref r JOIN issue_comment c ON c.id = r.entity_id
      JOIN issue i ON i.id = c.issue_id WHERE r.source = ${source} AND r.kind = 'comment' AND i.project_id = ${projectId}::uuid`
    const attachments = await this.prisma.$queryRaw<RefRow[]>`
      SELECT r.external_id, r.entity_id FROM external_ref r JOIN issue_attachment a ON a.id = r.entity_id
      JOIN issue i ON i.id = a.issue_id WHERE r.source = ${source} AND r.kind = 'attachment' AND i.project_id = ${projectId}::uuid`
    const links = await this.prisma.$queryRaw<RefRow[]>`
      SELECT r.external_id, r.entity_id FROM external_ref r JOIN issue_link l ON l.id = r.entity_id
      WHERE r.source = ${source} AND r.kind = 'link'`

    return {
      issue: new Map(issues.map((row) => [row.external_id, row.entity_id])),
      comment: new Set(comments.map((row) => row.external_id)),
      attachment: new Set(attachments.map((row) => row.external_id)),
      link: new Set(links.map((row) => row.external_id)),
    }
  }
}

type ExistingTargets = Pick<ExistingProject, 'types' | 'statuses'>

const emptyRefs = (): ExistingProject['imported'] => ({
  issue: new Map(),
  comment: new Set(),
  attachment: new Set(),
  link: new Set(),
})
