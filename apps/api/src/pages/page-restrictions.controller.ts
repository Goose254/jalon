// -- Imports bibliothèques --
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Put,
} from '@nestjs/common'

// -- Imports internes --
import { PageRestrictionService } from './page-restriction.service.js'
import { restrictionBody, restrictionKind } from './page.schemas.js'
import type { PageRestrictions, RestrictionKind } from './page.types.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PAGE = { page: 'params.pageId' } as const

/** Un genre de restriction inconnu est une ressource inconnue (404), jamais une 400. */
const kindOf = (value: string): RestrictionKind => {
  const parsed = restrictionKind.safeParse(value)
  if (!parsed.success) {
    throw new NotFoundException()
  }

  return parsed.data
}

/** Restrictions d'une page : lecture des listes, remplacement et levée, par genre (`view` ou `edit`). */
@Controller('pages/:pageId/restrictions')
export class PageRestrictionsController {
  constructor(private readonly restrictions: PageRestrictionService) {}

  @RequirePermission('page.read', PAGE)
  @Get()
  read(@Param('pageId') pageId: string): Promise<PageRestrictions> {
    return this.restrictions.read(pageId)
  }

  @RequirePermission('page.restrict', PAGE)
  @Put(':kind')
  set(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Param('kind') kind: string,
    @Body() body: unknown,
  ): Promise<PageRestrictions> {
    return this.restrictions.set(
      principal,
      pageId,
      kindOf(kind),
      parseBody(restrictionBody, body).principals,
    )
  }

  @RequirePermission('page.restrict', PAGE)
  @Delete(':kind')
  @HttpCode(204)
  clear(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Param('kind') kind: string,
  ): Promise<void> {
    return this.restrictions.clear(principal, pageId, kindOf(kind))
  }
}
