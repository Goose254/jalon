import type { INestApplication, Type } from '@nestjs/common'
import { Test } from '@nestjs/testing'

import { SecurityDoubles, doublesModule } from './security-doubles.js'
import { configureApp } from '../../src/app.setup.js'
import { SecurityModule } from '../../src/security/security.module.js'

/** Application réduite à la couche de sécurité et aux contrôleurs donnés, sans base ni Valkey. */
export const createSecuredApp = async (
  controllers: Type[],
  doubles: SecurityDoubles = new SecurityDoubles(),
): Promise<INestApplication> => {
  const moduleRef = await Test.createTestingModule({
    imports: [doublesModule(doubles), SecurityModule],
    controllers,
  }).compile()
  const app = moduleRef.createNestApplication()
  configureApp(app)

  return app
}
