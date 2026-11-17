// -- Imports internes --
import type { Prisma } from '../../database/generated/client.js'

/**
 * Écrit l'événement d'audit d'un changement de définition (sprint, version, réglage du projet) dans la transaction du
 * changement : l'un ne va pas sans l'autre.
 */
export const recordPlanning = async (
  tx: Prisma.TransactionClient,
  actorId: string | null,
  action: string,
  targetType: 'sprint' | 'version' | 'project',
  targetId: string,
  data: Prisma.InputJsonObject,
): Promise<void> => {
  await tx.auditEvent.create({ data: { actorId, action, targetType, targetId, data } })
}
