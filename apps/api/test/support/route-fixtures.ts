import { Controller, Get, Post, SetMetadata } from '@nestjs/common'

import {
  Authenticated,
  Internal,
  Public,
  RequirePermission,
  ROUTE_MARKERS_KEY,
} from '../../src/security/route-markers.js'

/** Une route par marqueur, plus une méthode qui n'est pas une route. */
@Controller('fixture')
export class MarkedFixtureController {
  @Public('EXP-90')
  @Get('public')
  open(): { ok: true } {
    return { ok: true }
  }

  @Public('EXP-91')
  @Post('public-write')
  openWrite(): { ok: true } {
    return { ok: true }
  }

  @Authenticated()
  @Get('authenticated')
  session(): { ok: true } {
    return { ok: true }
  }

  @Authenticated()
  @Post('authenticated-write')
  sessionWrite(): { ok: true } {
    return { ok: true }
  }

  @RequirePermission('issue.create', { scope: 'project' })
  @Post('permission')
  permission(): { ok: true } {
    return { ok: true }
  }

  @RequirePermission('instance.users.manage', { scope: 'instance' })
  @Post('instance-permission')
  instancePermission(): { ok: true } {
    return { ok: true }
  }

  @Internal()
  @Get('internal')
  internal(): { ok: true } {
    return { ok: true }
  }

  helper(): string {
    return 'pas une route'
  }
}

@Controller('unmarked')
export class UnmarkedFixtureController {
  @Get()
  forgotten(): { ok: true } {
    return { ok: true }
  }
}

@Controller('double')
export class DoublyMarkedFixtureController {
  @Authenticated()
  @Internal()
  @Get()
  twice(): { ok: true } {
    return { ok: true }
  }
}

@Controller('unknown')
export class UnknownMarkerFixtureController {
  @SetMetadata(ROUTE_MARKERS_KEY, [{ kind: 'sesame' }])
  @Get()
  strange(): { ok: true } {
    return { ok: true }
  }
}
