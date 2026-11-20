// -- Imports bibliothèques --
import { createHash, timingSafeEqual } from 'node:crypto'

import {
  Controller,
  Get,
  Headers,
  Inject,
  NotFoundException,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
import { MONITORING_PER_ADDRESS, MONITORING_WINDOW_MS } from './monitoring.constants.js'
import { MonitoringService } from './monitoring.service.js'
import type { MonitoringReport } from './monitoring.types.js'
import { originOf } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { RateLimitService, tooManyAttempts } from '../rate-limit/rate-limit.service.js'
import { Public } from '../security/route-markers.js'

const digest = (value: string): Buffer => createHash('sha256').update(value).digest()

/** Compare en temps constant, sur des empreintes de même longueur. */
const sameToken = (given: string, expected: string): boolean =>
  timingSafeEqual(digest(given), digest(expected))

const bearerOf = (authorization: string | undefined): string | null => {
  const match = /^Bearer (\S+)$/.exec(authorization ?? '')

  return match?.[1] ?? null
}

/**
 * Supervision depuis l'extérieur : un jeton porteur (`MONITORING_TOKEN`) ouvre une réponse qui ne contient que des états.
 * Sans jeton configuré, la route n'existe pour personne.
 */
@Controller('monitoring')
export class MonitoringController {
  constructor(
    private readonly monitoring: MonitoringService,
    private readonly limits: RateLimitService,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  @Public('EXP-10')
  @Get('health')
  async health(
    @Headers('authorization') authorization: string | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MonitoringReport> {
    const expected = this.config.MONITORING_TOKEN
    if (expected === undefined) {
      throw new NotFoundException()
    }
    const address = originOf(request, this.config).ip ?? 'inconnue'
    const hit = await this.limits.hit(
      'monitoring',
      address,
      MONITORING_PER_ADDRESS,
      MONITORING_WINDOW_MS,
    )
    if (!hit.allowed) {
      throw tooManyAttempts()
    }
    const given = bearerOf(authorization)
    if (given === null || !sameToken(given, expected)) {
      throw new UnauthorizedException()
    }
    const report = await this.monitoring.report()
    response.setHeader('Cache-Control', 'no-store')
    response.status(report.status === 'down' ? 503 : 200)

    return report
  }
}
