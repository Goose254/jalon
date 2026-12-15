import { Controller, Get, Post, SetMetadata } from '@nestjs/common'

import { McpController } from '../../src/security/mcp-route.js'
import {
  Authenticated,
  GuestAllowed,
  Internal,
  Public,
  RequirePermission,
  ROUTE_MARKERS_KEY,
} from '../../src/security/route-markers.js'
import { V1Controller } from '../../src/security/v1-route.js'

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

  @Authenticated()
  @GuestAllowed('GST-90')
  @Get('guest')
  guestOpen(): { ok: true } {
    return { ok: true }
  }

  @RequirePermission('issue.create', { project: 'params.projectId' })
  @Post('permission/:projectId')
  permission(): { ok: true } {
    return { ok: true }
  }

  @RequirePermission('instance.users.manage')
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

/** Une ouverture aux invités sur une route que garde une permission : refusée au démarrage. */
@Controller('guest-permission')
export class GuestOnPermissionFixtureController {
  @RequirePermission('instance.users.manage')
  @GuestAllowed('GST-91')
  @Get()
  leak(): { ok: true } {
    return { ok: true }
  }
}

/** Deux routes qui portent le même identifiant d'ouverture aux invités : refusées au démarrage. */
@Controller('guest-twice')
export class GuestDuplicateFixtureController {
  @Authenticated()
  @GuestAllowed('GST-90')
  @Get()
  again(): { ok: true } {
    return { ok: true }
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

/** Une route de l'API publique : sous /api/v1, par la marque `V1Controller`. */
@V1Controller('fixture')
export class V1FixtureController {
  @Authenticated()
  @Post('write')
  write(): { ok: true } {
    return { ok: true }
  }
}

/** Un chemin /api/v1 sans la marque : le jeton ne serait pas lu, le cookie le serait. */
@Controller('v1/leak')
export class V1PathWithoutMarkFixtureController {
  @Authenticated()
  @Get()
  leak(): { ok: true } {
    return { ok: true }
  }
}

/** Une route ouverte dans l'API publique : refusée, elle exige toujours un jeton. */
@V1Controller('open')
export class V1OpenFixtureController {
  @Public('EXP-92')
  @Get()
  open(): { ok: true } {
    return { ok: true }
  }
}

/** Une route ouverte sur le serveur MCP : refusée, elle exige toujours un jeton. */
@McpController()
export class McpOpenFixtureController {
  @Public('EXP-93')
  @Post()
  open(): { ok: true } {
    return { ok: true }
  }
}

/** Le chemin du serveur MCP sans la marque : le jeton ne serait pas lu, le cookie le serait. */
@Controller('mcp')
export class McpPathWithoutMarkFixtureController {
  @Authenticated()
  @Post()
  leak(): { ok: true } {
    return { ok: true }
  }
}
