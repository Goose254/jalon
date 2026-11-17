// -- Imports internes --
import type { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'

/** Événement d'audit d'une définition de champ ou d'option ; la valeur des tickets n'y figure jamais. */
export const recordField = (
  audit: AuditService,
  caller: AuthzCaller,
  action: string,
  projectId: string,
  targetType: 'custom_field' | 'custom_field_option' | 'project',
  targetId: string,
  data: Record<string, string | string[] | boolean | null>,
): Promise<void> =>
  audit.record({
    actorId: caller.userId,
    action: `field.${action}`,
    targetType,
    targetId,
    data: { projectId, ...data },
  })
