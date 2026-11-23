// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { writeAround } from './jira-extras-write.repo.js'
import { ensureFields } from './jira-field-write.repo.js'
import { writeIssues } from './jira-issue-write.repo.js'
import { recordRefs } from './jira-ref.repo.js'
import type { ProjectPlan } from './jira-types.js'
import { ensureWorkflow } from './jira-workflow.repo.js'
import type { WriteContext } from './jira-write-context.js'
import { PrismaService } from '../../database/prisma.service.js'
import { createKnowledgeBase } from '../../spaces/knowledge-base.repo.js'
import { lockProject } from '../../workflow/project-counter.repo.js'
import { seedProjectWorkflow } from '../../workflow/workflow-seed.repo.js'

/** Délai de la transaction d'un projet : un gros projet s'écrit en une fois, sans le délai court par défaut. */
const TRANSACTION_TIMEOUT_MS = 30 * 60 * 1000

export type WriteStats = {
  projectId: string
  created: boolean
  issues: number
  comments: number
  attachments: number
  links: number
  pendingLinks: number
  changes: number
  droppedValues: number
  refusedFields: string[]
}

/**
 * Écrit un projet entier dans une seule transaction : en cas d'échec rien n'est gardé. La base reste dans l'état que
 * produisent les écritures normales : compteur après le plus grand numéro, texte recherchable, observateurs, historique.
 */
@Injectable()
export class JiraWriteRepo {
  constructor(private readonly prisma: PrismaService) {}

  write(source: string, plan: ProjectPlan): Promise<WriteStats> {
    return this.prisma.$transaction(
      async (tx): Promise<WriteStats> => {
        const created = plan.existing === null
        const project =
          plan.existing?.id ??
          (
            await tx.project.create({
              data: {
                key: plan.key,
                name: plan.name,
                description: plan.description,
                leadId: plan.leadId,
              },
              select: { id: true },
            })
          ).id
        if (created) {
          await seedProjectWorkflow(tx, project)
        }
        // Un projet importé reçoit sa base de connaissances comme un projet créé à la main ; celui qui a été importé
        // sans elle la reçoit au passage suivant.
        const space = await tx.space.findUnique({
          where: { projectId: project },
          select: { id: true },
        })
        if (space === null) {
          await createKnowledgeBase(
            tx,
            await tx.project.findUniqueOrThrow({
              where: { id: project },
              select: { id: true, key: true, name: true, archivedAt: true },
            }),
          )
        }
        await lockProject(tx, project)
        const workflow = await ensureWorkflow(tx, project, plan)
        const { fields, refused } = await ensureFields(tx, project, plan.fields)
        const ctx: WriteContext = {
          projectId: project,
          source,
          plan,
          workflow,
          fields,
          idByKey: new Map(),
          idByJira: new Map(),
          keyByJira: new Map(),
        }
        const { written, dropped } = await writeIssues(tx, ctx)
        const around = await writeAround(tx, ctx, written)
        const highest = Math.max(0, ...written.map((entry) => entry.issue.number))
        await tx.$executeRaw`UPDATE "project_issue_counter" SET "last_number" = GREATEST("last_number", ${highest}) WHERE "project_id" = ${project}::uuid`
        await recordRefs(tx, source, 'project', [{ externalId: plan.jiraId, entityId: project }])
        await recordRefs(
          tx,
          source,
          'issue',
          written
            .filter((entry) => entry.fresh)
            .map((entry) => ({ externalId: entry.issue.jiraId, entityId: entry.id })),
        )

        return {
          projectId: project,
          created,
          issues: written.filter((entry) => entry.fresh).length,
          comments: around.comments,
          attachments: around.attachments,
          links: around.links,
          pendingLinks: around.pendingLinks,
          changes: around.changes,
          droppedValues: dropped,
          refusedFields: refused,
        }
      },
      { timeout: TRANSACTION_TIMEOUT_MS, maxWait: 30_000 },
    )
  }
}
