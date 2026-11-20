// -- Imports bibliothèques --
import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { ReferenceService } from './reference.service.js'
import type { ReferenceItem } from './reference.types.js'
import { parseBody } from '../auth/request-context.js'
import { issueNumber } from '../issues/issue-params.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated, RequirePermission } from '../security/route-markers.js'

const PAGE = { page: 'params.pageId' } as const
const PROJECT = { project: 'params.projectId' } as const

/** Au plus ce nombre d'identifiants, et de clés, par résolution. */
const RESOLVE_MAX = 100

const resolveBody = z
  .strictObject({
    ids: z.array(z.uuid()).max(RESOLVE_MAX).default([]),
    keys: z.array(z.string().min(1).max(50)).max(RESOLVE_MAX).default([]),
  })
  .refine((body) => body.ids.length + body.keys.length > 0)

/** Références entre pages et tickets, et résolution des titres des cibles lisibles. */
@Controller()
export class ReferencesController {
  constructor(private readonly references: ReferenceService) {}

  /** Ce que la page cite. */
  @RequirePermission('page.read', PAGE)
  @Get('pages/:pageId/references')
  async cited(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
  ): Promise<{ items: ReferenceItem[] }> {
    return { items: await this.references.references(principal, pageId) }
  }

  /** Ce qui cite la page : « mentionné dans ». */
  @RequirePermission('page.read', PAGE)
  @Get('pages/:pageId/mentioned-in')
  async mentionedIn(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
  ): Promise<{ items: ReferenceItem[] }> {
    return { items: await this.references.mentionedIn(principal, pageId) }
  }

  /** Les pages qui citent le ticket. */
  @RequirePermission('project.read', PROJECT)
  @Get('projects/:projectId/issues/:number/mentioned-in')
  async issueMentionedIn(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
  ): Promise<{ items: ReferenceItem[] }> {
    return {
      items: await this.references.pagesMentioning(principal, projectId, issueNumber(number)),
    }
  }

  /** Les pages que le ticket cite. */
  @RequirePermission('project.read', PROJECT)
  @Get('projects/:projectId/issues/:number/references')
  async issueReferences(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
  ): Promise<{ items: ReferenceItem[] }> {
    return {
      items: await this.references.pagesCitedBy(principal, projectId, issueNumber(number)),
    }
  }

  /** Titre et adresse des cibles que l'appelant lit ; rien pour les autres, qui ne se distinguent pas d'une cible inconnue. */
  @Authenticated()
  @Post('references/resolve')
  @HttpCode(200)
  async resolve(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
  ): Promise<{ resolved: ReferenceItem[] }> {
    const { ids, keys } = parseBody(resolveBody, body)

    return { resolved: await this.references.resolve(principal, ids, keys) }
  }
}
