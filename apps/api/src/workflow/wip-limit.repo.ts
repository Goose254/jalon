// -- Imports internes --
import { lockProject } from './project-counter.repo.js'
import type { Prisma } from '../database/generated/client.js'

type Config = {
  wip_limit: number | null
  blocking: boolean
  sprints_enabled: boolean
  is_epic: boolean
  sprint_active: boolean
}

/**
 * Dit, dans la transaction du déplacement, si l'entrée d'un ticket dans une colonne est refusée parce que sa limite
 * d'en-cours est atteinte et que le projet a choisi des limites bloquantes. La colonne compte ce que le tableau y montre : les tickets
 * qui ne sont pas des epics, et ceux du sprint actif quand le projet planifie par sprints. Un epic, ou un ticket hors
 * du sprint actif, n'est pas sur le tableau : il n'est pas limité. Le verrou du projet sérialise deux entrées
 * simultanées dans la dernière place.
 */
export const wipBlocks = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  issueId: string,
  toStatusId: string,
): Promise<boolean> => {
  const [config] = await tx.$queryRaw<Config[]>`
    SELECT s."wip_limit", p."wip_limits_blocking" AS blocking, p."sprints_enabled",
      t."is_epic",
      COALESCE(sp."state" = 'active', false) AS sprint_active
    FROM "issue_status" s
      JOIN "project" p ON p."id" = s."project_id"
      JOIN "issue" i ON i."id" = ${issueId}::uuid
      JOIN "issue_type" t ON t."id" = i."type_id"
      LEFT JOIN "sprint" sp ON sp."id" = i."sprint_id"
    WHERE s."id" = ${toStatusId}::uuid AND s."project_id" = ${projectId}::uuid`
  if (
    config === undefined ||
    !config.blocking ||
    config.wip_limit === null ||
    config.is_epic ||
    (config.sprints_enabled && !config.sprint_active)
  ) {
    return false
  }
  await lockProject(tx, projectId)
  const [{ n }] = (await tx.$queryRaw<{ n: number }[]>`
    SELECT COUNT(*)::int AS n
    FROM "issue" i
      JOIN "issue_type" t ON t."id" = i."type_id"
      LEFT JOIN "sprint" sp ON sp."id" = i."sprint_id"
    WHERE i."project_id" = ${projectId}::uuid AND i."status_id" = ${toStatusId}::uuid
      AND i."id" <> ${issueId}::uuid AND NOT t."is_epic"
      AND (${config.sprints_enabled}::boolean = false OR sp."state" = 'active')`) as [{ n: number }]

  return n >= config.wip_limit
}
