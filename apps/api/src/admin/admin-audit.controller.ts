// -- Imports bibliothèques --
import { BadRequestException, Controller, Get, Query } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { AuditReadService } from './audit-read.service.js'
import { decodeCursor } from '../audit/audit-cursor.js'
import type { AuditPage } from '../audit/audit.types.js'
import { parseBody } from '../auth/request-context.js'
import { RequirePermission } from '../security/route-markers.js'

export const AUDIT_PAGE_DEFAULT = 50
export const AUDIT_PAGE_MAX = 100

const auditQuery = z.object({
  category: z
    .string()
    .regex(/^[a-z_]{1,40}$/)
    .optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(AUDIT_PAGE_MAX).default(AUDIT_PAGE_DEFAULT),
})

/** Journal d'audit en lecture : du plus récent au plus ancien, par pages à curseur. */
@Controller('admin/audit-events')
export class AdminAuditController {
  constructor(private readonly audit: AuditReadService) {}

  @RequirePermission('instance.audit.read')
  @Get()
  list(@Query() query: unknown): Promise<AuditPage> {
    const { category, from, to, cursor, limit } = parseBody(auditQuery, query)
    const after = cursor === undefined ? undefined : decodeCursor(cursor)
    if (after === null) {
      throw new BadRequestException('Requête invalide.')
    }

    return this.audit.list({
      limit,
      ...(category === undefined ? {} : { category }),
      ...(from === undefined ? {} : { from: new Date(from) }),
      ...(to === undefined ? {} : { to: new Date(to) }),
      ...(after === undefined ? {} : { after }),
    })
  }
}
