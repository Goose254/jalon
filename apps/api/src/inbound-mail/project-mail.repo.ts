// -- Imports bibliothèques --
import type { IssuePriority } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'
import type { JsonObject } from '../issues/issue.types.js'

/** Réglages du courriel d'un projet tels que la base les rend, jeton chiffré compris. */
export type InboxRow = {
  projectId: string
  enabled: boolean
  tokenSealed: string
  typeId: string | null
  applyTemplate: boolean
}

/** Ce que l'adresse d'un projet ouvre : le projet, son état et ses réglages. */
export type InboxTarget = InboxRow & { projectKey: string; archived: boolean }

/** Ce qu'un modèle par défaut apporte à un ticket créé par courriel. */
export type MailTemplate = {
  titlePrefix: string
  description: JsonObject | null
  priority: IssuePriority | null
  labels: string[]
}

/** Courriel entrant des projets : le seul accès à la table de leurs adresses. */
@Injectable()
export class ProjectMailRepo {
  constructor(private readonly prisma: PrismaService) {}

  async find(projectId: string): Promise<InboxRow | null> {
    return this.prisma.projectMailInbox.findUnique({
      where: { projectId },
      select: {
        projectId: true,
        enabled: true,
        tokenSealed: true,
        typeId: true,
        applyTemplate: true,
      },
    })
  }

  async findByTokenHash(tokenHash: string): Promise<InboxTarget | null> {
    const row = await this.prisma.projectMailInbox.findUnique({
      where: { tokenHash },
      select: {
        projectId: true,
        enabled: true,
        tokenSealed: true,
        typeId: true,
        applyTemplate: true,
        project: { select: { key: true, archivedAt: true } },
      },
    })
    if (row === null) {
      return null
    }
    const { project, ...inbox } = row

    return { ...inbox, projectKey: project.key, archived: project.archivedAt !== null }
  }

  /** Écrit les réglages ; un projet qui n'a pas encore d'adresse reçoit `token`. */
  async save(
    projectId: string,
    settings: { enabled: boolean; typeId: string | null; applyTemplate: boolean },
    token: { hash: string; sealed: string },
  ): Promise<void> {
    await this.prisma.projectMailInbox.upsert({
      where: { projectId },
      create: { projectId, ...settings, tokenHash: token.hash, tokenSealed: token.sealed },
      update: settings,
    })
  }

  /** Remplace le jeton : l'ancienne adresse cesse aussitôt de mener au projet. */
  async replaceToken(projectId: string, token: { hash: string; sealed: string }): Promise<void> {
    await this.prisma.projectMailInbox.upsert({
      where: { projectId },
      create: { projectId, tokenHash: token.hash, tokenSealed: token.sealed },
      update: { tokenHash: token.hash, tokenSealed: token.sealed },
    })
  }

  async typeBelongs(projectId: string, typeId: string): Promise<boolean> {
    return (await this.prisma.issueType.count({ where: { projectId, id: typeId } })) === 1
  }

  /** Le type par défaut du projet : le premier qui n'est ni un epic ni une sous-tâche. */
  async defaultTypeId(projectId: string): Promise<string | null> {
    const row = await this.prisma.issueType.findFirst({
      where: { projectId, isEpic: false, isSubtask: false },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      select: { id: true },
    })

    return row?.id ?? null
  }

  async isSubtaskOrEpic(typeId: string): Promise<boolean> {
    const row = await this.prisma.issueType.findUnique({
      where: { id: typeId },
      select: { isEpic: true, isSubtask: true },
    })

    return row === null || row.isEpic || row.isSubtask
  }

  async defaultTemplate(projectId: string, typeId: string): Promise<MailTemplate | null> {
    const row = await this.prisma.issueTemplate.findFirst({
      where: { projectId, typeId, isDefault: true },
      select: { titlePrefix: true, description: true, priority: true, labels: true },
    })

    return row === null
      ? null
      : {
          titlePrefix: row.titlePrefix,
          description: (row.description as JsonObject | null) ?? null,
          priority: row.priority,
          labels: row.labels ?? [],
        }
  }
}
