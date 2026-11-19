/*
 * Le montage commun des tests du lien GitLab : l'application complète (vraie base, vrai Valkey) avec un transport plus
 * rapide, une fausse instance GitLab, un projet avec ses personnes, un administrateur d'instance, et de quoi livrer des
 * webhooks et faire tourner la file à la main.
 */

// -- Imports bibliothèques --
import { Test } from '@nestjs/testing'
import request from 'supertest'

// -- Imports internes --
import { FakeMailTransport } from './accounts.js'
import type { AccountsContext } from './accounts.js'
import { FAKE_TOKEN, startFakeGitlab } from './fake-gitlab/fake-gitlab.js'
import type { FakeGitlab, FakeProject } from './fake-gitlab/fake-gitlab.js'
import { withInstanceRole, send } from './people.js'
import type { Person } from './people.js'
import { purgeTickets, seedTicketWorld } from './tickets.js'
import type { TicketWorld } from './tickets.js'
import { AppModule } from '../../src/app.module.js'
import { configureApp } from '../../src/app.setup.js'
import { APP_CONFIG } from '../../src/config/config.module.js'
import { parseEnv } from '../../src/config/env.js'
import type { Env } from '../../src/config/env.js'
import { PrismaService } from '../../src/database/prisma.service.js'
import { GITLAB_REQUESTER_OPTIONS } from '../../src/gitlab/connections/gitlab-clients.service.js'
import { EventWorker } from '../../src/gitlab/queue/event-worker.service.js'
import { InvitationService } from '../../src/identity/invitation.service.js'
import { MAIL_TRANSPORT } from '../../src/mail/mail.types.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'

export const SUFFIX = '@gitlab.example.test'

/** Origine publique de l'application dans ces tests : une adresse que GitLab peut joindre, pas la boucle locale des autres suites. */
export const GITLAB_TEST_ORIGIN = 'https://jalon.example.com'

export type GitlabHarness = {
  context: AccountsContext
  fake: FakeGitlab
  /** Le projet de test et ses personnes ; `clean` en construit un neuf. */
  readonly world: TicketWorld
  readonly instanceAdmin: Person
  worker: EventWorker
  /** Change l'origine de l'application (requêtes comprises) ; rend la fonction qui rétablit la précédente. */
  useOrigin: (origin: string) => () => void
  /** Le projet GitLab de la fausse instance que les tests relient au projet de test. */
  readonly gitlabProject: FakeProject
  /** Crée la connexion (par l'API) et rend sa vue. */
  connect: () => Promise<{ id: string; bot: { id: number } }>
  /** Relie le projet GitLab au projet de test (par l'API) ; rend l'identifiant du lien et le secret du webhook (vide sans webhook). */
  link: (
    connectionId: string,
    body?: Record<string, unknown>,
  ) => Promise<{ id: string; secret: string }>
  /** Livre une charge comme GitLab le ferait : sans en-tête de l'application, avec le secret du lien. */
  deliver: (
    linkId: string,
    secret: string,
    payload: unknown,
    headers?: Record<string, string>,
  ) => request.Test
  /** Remet les limites de débit à zéro, sans toucher au reste. */
  resetLimitsForTest: () => Promise<void>
  /** Repart de zéro : projet, personnes, liens, connexions, limites de débit et fausse instance. */
  clean: () => Promise<void>
  close: () => Promise<void>
}

export const startGitlabHarness = async (key: string): Promise<GitlabHarness> => {
  const mail = new FakeMailTransport()
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MAIL_TRANSPORT)
    .useValue(mail)
    .overrideProvider(APP_CONFIG)
    .useValue({ ...parseEnv(process.env), APP_ORIGIN: GITLAB_TEST_ORIGIN } satisfies Env)
    .overrideProvider(GITLAB_REQUESTER_OPTIONS)
    .useValue({ requestsPerSecond: 1000, sleep: () => Promise.resolve() })
    .compile()
  const app = moduleRef.createNestApplication()
  configureApp(app)
  await app.init()
  const context: AccountsContext = {
    app,
    prisma: app.get(PrismaService),
    valkey: app.get(ValkeyService),
    mail,
    invitations: app.get(InvitationService),
    origin: GITLAB_TEST_ORIGIN,
    server: () => app.getHttpServer(),
  }
  const appConfig = app.get<Env>(APP_CONFIG)
  await purgeTickets(context, SUFFIX, [key])
  await context.prisma.gitlabConnection.deleteMany({ where: { name: { startsWith: 'suite-' } } })
  const fake = await startFakeGitlab()
  const seed = async (): Promise<{ world: TicketWorld; instanceAdmin: Person }> => ({
    world: await seedTicketWorld(context, SUFFIX, key),
    instanceAdmin: await withInstanceRole(context, `gitlab-admin${SUFFIX}`, 'instance-admin'),
  })
  let { world, instanceAdmin } = await seed()
  fake.addProject(7, 'group/app')
  const gitlabProject = (): FakeProject => fake.projects.get(7) as FakeProject

  const connect = async (): Promise<{ id: string; bot: { id: number } }> => {
    const created = await send(
      context,
      instanceAdmin,
      'post',
      '/api/admin/integrations/gitlab/connections',
      {
        name: 'suite-gitlab',
        baseUrl: fake.origin,
        token: FAKE_TOKEN,
      },
    )
    if (created.status !== 201) {
      throw new Error(
        `Connexion de test refusée : ${created.status} ${JSON.stringify(created.body)}`,
      )
    }

    return created.body as { id: string; bot: { id: number } }
  }

  const link = async (
    connectionId: string,
    body: Record<string, unknown> = {},
  ): Promise<{ id: string; secret: string }> => {
    const created = await send(context, world.admin, 'post', `${world.base}/gitlab/links`, {
      connectionId,
      project: 'group/app',
      ...body,
    })
    if (created.status !== 201) {
      throw new Error(`Lien de test refusé : ${created.status} ${JSON.stringify(created.body)}`)
    }
    const hook = gitlabProject().hooks.at(-1)
    if (body['webhook'] === false) {
      return { id: (created.body as { id: string }).id, secret: '' }
    }
    if (hook === undefined) {
      throw new Error('Aucun webhook enregistré dans la fausse instance.')
    }

    return { id: (created.body as { id: string }).id, secret: hook.token }
  }

  const deliver = (
    linkId: string,
    secret: string,
    payload: unknown,
    headers: Record<string, string> = {},
  ): request.Test =>
    request(context.server())
      .post(`/hooks/gitlab/${linkId}`)
      .set('X-Gitlab-Token', secret)
      .set(headers)
      .send(payload as object)

  return {
    context,
    fake,
    get world() {
      return world
    },
    get instanceAdmin() {
      return instanceAdmin
    },
    worker: app.get(EventWorker),
    useOrigin: (origin: string) => {
      const previous = appConfig.APP_ORIGIN
      appConfig.APP_ORIGIN = origin
      context.origin = origin

      return () => {
        appConfig.APP_ORIGIN = previous
        context.origin = previous
      }
    },
    get gitlabProject() {
      return gitlabProject()
    },
    connect,
    link,
    deliver,
    resetLimitsForTest: async () => {
      const keys = await context.valkey.client.keys('jalon:rl:*')
      if (keys.length > 0) {
        await context.valkey.client.del(...keys)
      }
    },
    clean: async () => {
      await purgeTickets(context, SUFFIX, [key])
      await context.prisma.gitlabConnection.deleteMany({
        where: { name: { startsWith: 'suite-' } },
      })
      ;({ world, instanceAdmin } = await seed())
      fake.reset()
      fake.addProject(7, 'group/app')
      const keys = await context.valkey.client.keys('jalon:rl:*')
      if (keys.length > 0) {
        await context.valkey.client.del(...keys)
      }
    },
    close: async () => {
      await purgeTickets(context, SUFFIX, [key])
      await context.prisma.gitlabConnection.deleteMany({
        where: { name: { startsWith: 'suite-' } },
      })
      await fake.close()
      await context.app.close()
    },
  }
}
