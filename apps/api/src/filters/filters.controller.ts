// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'

// -- Imports internes --
import { createFilterBody, listFiltersQuery, updateFilterBody } from './filter.schemas.js'
import { FilterService } from './filter.service.js'
import type { SavedFilterView } from './filter.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

/** Filtres enregistrés de l'appelant et ceux que ses projets partagent. */
@Controller('filters')
export class FiltersController {
  constructor(private readonly filters: FilterService) {}

  @Authenticated()
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: unknown,
  ): Promise<{ filters: SavedFilterView[] }> {
    const { project } = parseBody(listFiltersQuery, query)

    return { filters: await this.filters.list(principal, project) }
  }

  @Authenticated()
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
  ): Promise<SavedFilterView> {
    return this.filters.create(principal, parseBody(createFilterBody, body))
  }

  @Authenticated()
  @Patch(':id')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<SavedFilterView> {
    return this.filters.update(principal, resourceId(id), parseBody(updateFilterBody, body))
  }

  @Authenticated()
  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentPrincipal() principal: Principal, @Param('id') id: string): Promise<void> {
    return this.filters.remove(principal, resourceId(id))
  }
}
