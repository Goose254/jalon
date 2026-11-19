import type { INestApplication, LoggerService, Type } from '@nestjs/common'
import { Logger } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { Secret, TOTP } from 'otpauth'
import request from 'supertest'
import type { Response } from 'supertest'

import { grantInstanceAdmin } from './authz.js'
import { TEST_APP_ORIGIN } from './test-env.js'
import { AppModule } from '../../src/app.module.js'
import { configureApp } from '../../src/app.setup.js'
import { CredentialRepo } from '../../src/credentials/credential.repo.js'
import { PasswordService } from '../../src/credentials/password.service.js'
import { RecoveryCodeService } from '../../src/credentials/recovery-code.service.js'
import { TotpService } from '../../src/credentials/totp.service.js'
import { PrismaService } from '../../src/database/prisma.service.js'
import { InvitationService } from '../../src/identity/invitation.service.js'
import { MAIL_TRANSPORT } from '../../src/mail/mail.types.js'
import type { MailContent, MailTransport } from '../../src/mail/mail.types.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'

export const PASSWORD = 'une phrase de passe assez rare 7!'

/** Transport de courrier en mémoire : aucun serveur SMTP n'est nécessaire. */
export class FakeMailTransport implements MailTransport {
  readonly sent: (MailContent & { from: string })[] = []
  failing = false

  send(message: MailContent & { from: string }): Promise<void> {
    if (this.failing) {
      return Promise.reject(new Error('SMTP indisponible'))
    }
    this.sent.push(message)

    return Promise.resolve()
  }
}

export type AccountsContext = {
  app: INestApplication
  prisma: PrismaService
  valkey: ValkeyService
  mail: FakeMailTransport
  invitations: InvitationService
  /** Origine que les requêtes d'écriture présentent, quand l'application en a une autre que celle des tests. */
  origin?: string
  server: () => ReturnType<INestApplication['getHttpServer']>
}

/**
 * Application complète (vraie base, vrai Valkey) dont seul le transport de courrier est remplacé ;
 * `controllers` ajoute des routes d'essai à l'application réelle.
 */
export const createAccountsApp = async (controllers: Type[] = []): Promise<AccountsContext> => {
  const mail = new FakeMailTransport()
  const moduleRef = await Test.createTestingModule({ imports: [AppModule], controllers })
    .overrideProvider(MAIL_TRANSPORT)
    .useValue(mail)
    .compile()
  const app = moduleRef.createNestApplication()
  configureApp(app)
  await app.init()

  return {
    app,
    prisma: app.get(PrismaService),
    valkey: app.get(ValkeyService),
    mail,
    invitations: app.get(InvitationService),
    server: () => app.getHttpServer(),
  }
}

/** Requête POST qui passe la garde CSRF ; un cookie optionnel est joint. */
export const csrfPost = (
  server: ReturnType<INestApplication['getHttpServer']>,
  path: string,
  cookie?: string,
): request.Test => {
  const test = request(server).post(path).set('X-Jalon-CSRF', '1').set('Origin', TEST_APP_ORIGIN)

  return cookie === undefined ? test : test.set('Cookie', cookie)
}

/** `nom=valeur` du cookie posé par la réponse, ou `null` ; une valeur vide (cookie effacé) donne `null`. */
export const cookiePair = (response: Response, name: string): string | null => {
  const header = response.headers['set-cookie'] as string[] | string | undefined
  const lines = Array.isArray(header) ? header : header === undefined ? [] : [header]
  const line = lines.find((entry) => entry.startsWith(`${name}=`))
  const pair = line?.split(';')[0]

  return pair === undefined || pair === `${name}=` ? null : pair
}

/** Ligne `Set-Cookie` brute d'un cookie, pour contrôler ses attributs. */
export const setCookieLine = (response: Response, name: string): string | undefined => {
  const header = response.headers['set-cookie'] as string[] | string | undefined
  const lines = Array.isArray(header) ? header : header === undefined ? [] : [header]

  return lines.find((entry) => entry.startsWith(`${name}=`))
}

/** Code TOTP du secret à l'instant donné ; `offsetSteps` choisit un autre pas de 30 secondes. */
export const totpCode = (secret: string, offsetSteps = 0, now: number = Date.now()): string =>
  TOTP.generate({ secret: Secret.fromBase32(secret), timestamp: now + offsetSteps * 30_000 })

/** Jeton d'invitation extrait du lien. */
export const tokenOfLink = (link: string): string => link.split('/').at(-1) ?? ''

export type SeededAccount = {
  userId: string
  email: string
  secret: string
  recoveryCodes: string[]
}

/**
 * Compte actif prêt à se connecter, créé par les services sans passer par HTTP (aucune limite de débit
 * consommée). Le premier code est confirmé deux minutes dans le passé : les codes du présent restent
 * acceptables.
 */
export const seedActiveAccount = async (
  context: AccountsContext,
  email: string,
  options: { admin?: boolean } = {},
): Promise<SeededAccount> => {
  const { app, prisma } = context
  const user = await prisma.user.create({
    data: {
      email,
      displayName: 'Camille Test',
      status: 'active',
    },
  })
  if (options.admin === true) {
    await grantInstanceAdmin(prisma, user.id)
  }
  const passwords = app.get(PasswordService)
  await app.get(CredentialRepo).savePasswordHash(user.id, await passwords.hash(PASSWORD))
  const totp = app.get(TotpService)
  const { secret } = await totp.startEnrollment(user.id, email)
  await totp.confirmEnrollment(user.id, totpCode(secret, -4), Date.now() - 120_000)
  const recoveryCodes = await app.get(RecoveryCodeService).issue(user.id)

  return { userId: user.id, email, secret, recoveryCodes }
}

/** Récupère tout ce que les journaux de l'application écrivent le temps d'une action. */
export const captureLogs = async (action: () => Promise<void>): Promise<string> => {
  const lines: string[] = []
  const sink = (message: unknown, ...rest: unknown[]): void => {
    lines.push([message, ...rest].map((part) => String(part)).join(' '))
  }
  const logger: LoggerService = { log: sink, error: sink, warn: sink, debug: sink, verbose: sink }
  Logger.overrideLogger(logger)
  try {
    await action()
  } finally {
    Logger.overrideLogger(true)
  }

  return lines.join('\n')
}
