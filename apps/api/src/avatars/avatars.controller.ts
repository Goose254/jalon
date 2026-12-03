// -- Imports bibliothèques --
import { AVATAR_UPLOAD_MAX_BYTES, avatarPresetSchema } from '@jalon/shared'
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Put,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common'
import type { Request, Response } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { AvatarService } from './avatar.service.js'
import { readBody } from './read-body.js'
import { resourceId } from '../admin/admin-params.js'
import { originOf, parseBody } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated, RequirePermission } from '../security/route-markers.js'

const presetBody = z.object({ preset: avatarPresetSchema }).strict()

/**
 * Avatar du compte connecté : une image intégrée, une image déposée (corps brut, contrôlé par le serveur) ou le retour
 * aux initiales. Aucune route ne prend un identifiant de compte : une personne ne change que le sien.
 */
@Controller('account/avatar')
export class AccountAvatarController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly avatars: AvatarService,
  ) {}

  @Authenticated()
  @Put()
  @HttpCode(204)
  async preset(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<void> {
    const { preset } = parseBody(presetBody, body)
    await this.avatars.choosePreset(principal.userId, preset, originOf(request, this.config).ip)
  }

  // Le corps est le fichier lui-même : le type annoncé par le client n'est jamais lu.
  @Authenticated()
  @Put('image')
  @HttpCode(204)
  async image(@CurrentPrincipal() principal: Principal, @Req() request: Request): Promise<void> {
    const bytes = await readBody(request, AVATAR_UPLOAD_MAX_BYTES)
    await this.avatars.uploadImage(principal.userId, bytes, originOf(request, this.config).ip)
  }

  @Authenticated()
  @Delete()
  @HttpCode(204)
  async clear(@CurrentPrincipal() principal: Principal, @Req() request: Request): Promise<void> {
    await this.avatars.clear(principal.userId, principal.userId, originOf(request, this.config).ip)
  }
}

/**
 * L'image déposée d'une personne. Toute personne connectée de l'instance la lit, comme elle lit les noms ; rien n'est
 * public. L'adresse porte la version de l'avatar (`?v=`) : une image qui change prend une autre adresse, et la
 * précédente peut rester en cache privé longtemps.
 */
@Controller('avatars')
export class AvatarFileController {
  constructor(private readonly avatars: AvatarService) {}

  @Authenticated()
  @Get(':userId')
  async file(
    @Param('userId') userId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { avatar, stream } = await this.avatars.open(resourceId(userId))
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    response.setHeader('Cache-Control', 'private, max-age=31536000, immutable')
    response.setHeader('Vary', 'Cookie')

    return new StreamableFile(stream, { type: avatar.contentType, length: avatar.size })
  }
}

/** Un administrateur retire l'image d'une personne ; il n'en pose jamais. */
@Controller('admin/users/:id/avatar')
export class AdminAvatarController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly avatars: AvatarService,
  ) {}

  @RequirePermission('instance.users.manage')
  @Delete()
  @HttpCode(204)
  async remove(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.avatars.clear(principal.userId, resourceId(id), originOf(request, this.config).ip)
  }
}
