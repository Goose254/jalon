// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { addRelationBody } from './page-relation.schemas.js'
import { PageRelationService } from './page-relation.service.js'
import type { PageRelationView } from './page-relation.types.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PAGE = { page: 'params.pageId' } as const

/** Liens explicites d'une page ou d'un dossier : liste, ajout, retrait. */
@Controller('pages/:pageId/relations')
export class PageRelationsController {
  constructor(private readonly relations: PageRelationService) {}

  @RequirePermission('page.read', PAGE)
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
  ): Promise<{ items: PageRelationView[] }> {
    return { items: await this.relations.list(principal, pageId) }
  }

  @RequirePermission('page.edit', PAGE)
  @Post()
  add(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Body() body: unknown,
  ): Promise<PageRelationView> {
    const input = parseBody(addRelationBody, body)

    return this.relations.add(principal, pageId, input.target, input.note ?? '')
  }

  @RequirePermission('page.edit', PAGE)
  @Delete(':relationId')
  @HttpCode(204)
  async remove(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Param('relationId') relationId: string,
  ): Promise<void> {
    await this.relations.remove(principal, pageId, relationId)
  }
}
