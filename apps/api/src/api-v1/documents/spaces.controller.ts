// -- Imports bibliothèques --
import { Get, Param, Post, Req } from '@nestjs/common'
import type { Request } from 'express'
import { z } from 'zod'

// -- Imports internes --
import {
  pageSchema,
  pageTreeSchema,
  spacePageSchema,
  spaceSchema,
  toPage,
  toPageTree,
  toSpace,
} from './document.dto.js'
import { createPageBody, placementOfBody } from '../../pages/page.schemas.js'
import { PageService } from '../../pages/page.service.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { Authenticated, RequirePermission } from '../../security/route-markers.js'
import { SpaceService } from '../../spaces/space.service.js'
import { IdempotencyService } from '../core/idempotency.service.js'
import { ApiV1, Operation, V1Body, V1Query } from '../core/operation.js'
import { paginateList, pagingShape } from '../core/pagination.js'

const TAG = 'Spaces'
const SPACE = { space: 'params.spaceId' } as const

export const listSpacesQuery = z
  .object({
    archived: z
      .enum(['true', 'false', 'all'])
      .default('false')
      .describe('`false` (default): active spaces; `true`: archived ones; `all`: both.'),
    ...pagingShape,
  })
  .strict()

const list = {
  id: 'listSpaces',
  summary: 'List spaces',
  description:
    'Spaces the token can read: standalone spaces and the knowledge base of readable projects.',
  tag: TAG,
  query: listSpacesQuery,
  response: spacePageSchema,
  errors: [400],
} as const

const read = {
  id: 'getSpace',
  summary: 'Read a space',
  tag: TAG,
  response: spaceSchema,
  errors: [404],
} as const

const tree = {
  id: 'getPageTree',
  summary: 'Read the page tree of a space',
  description: 'Titles only, without content, for the pages the token can read.',
  tag: TAG,
  response: pageTreeSchema,
  errors: [404],
} as const

const create = {
  id: 'createPage',
  summary: 'Create a page',
  description:
    'In the root of the space or under `parentId`, last among its siblings unless a placement is given. The content is optional. Honours `Idempotency-Key`.',
  tag: 'Pages',
  status: 201,
  body: createPageBody,
  response: pageSchema,
  idempotent: true,
  errors: [400, 403, 404, 409],
} as const

/** Espaces documentaires : liste, lecture, arbre des pages et création d'une page. */
@ApiV1('spaces')
export class V1SpacesController {
  constructor(
    private readonly spaces: SpaceService,
    private readonly pages: PageService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Authenticated()
  @Operation(list)
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @V1Query() query: z.infer<typeof listSpacesQuery>,
  ): Promise<{ items: ReturnType<typeof toSpace>[]; nextCursor: string | null }> {
    const archived = query.archived === 'all' ? undefined : query.archived === 'true'
    const page = paginateList(
      await this.spaces.list(principal, archived),
      query,
      (item) => item.key,
    )

    return { items: page.items.map(toSpace), nextCursor: page.nextCursor }
  }

  @RequirePermission('page.read', SPACE)
  @Operation(read)
  @Get(':spaceId')
  async get(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
  ): Promise<ReturnType<typeof toSpace>> {
    return toSpace(await this.spaces.get(principal, spaceId))
  }

  @RequirePermission('page.read', SPACE)
  @Operation(tree)
  @Get(':spaceId/pages')
  async tree(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
  ): Promise<ReturnType<typeof toPageTree>> {
    return toPageTree(await this.pages.tree(principal, spaceId))
  }

  @RequirePermission('page.create', SPACE)
  @Operation(create)
  @Post(':spaceId/pages')
  async create(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
    @V1Body() input: z.infer<typeof createPageBody>,
    @Req() request: Request,
  ): Promise<ReturnType<typeof toPage>> {
    return this.idempotency.run(request, principal, async () =>
      toPage(
        await this.pages.create(
          principal,
          spaceId,
          {
            title: input.title,
            parentId: input.parentId ?? null,
            ...(input.kind === undefined ? {} : { kind: input.kind }),
            ...(input.icon === undefined ? {} : { icon: input.icon }),
            ...(input.iconColor === undefined ? {} : { iconColor: input.iconColor }),
            ...(input.content === undefined ? {} : { content: input.content }),
          },
          placementOfBody(input),
        ),
      ),
    )
  }
}
