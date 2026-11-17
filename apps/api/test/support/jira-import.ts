import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Test } from '@nestjs/testing'
import type { TestingModule } from '@nestjs/testing'

import { FakeMailTransport } from './accounts.js'
import { clearStoredFiles } from './content.js'
import { ADDRESSES } from './fake-jira/fake-jira-data.js'
import { FAKE_EMAIL, FAKE_TOKEN, startFakeJira } from './fake-jira/fake-jira.js'
import type { FakeJira } from './fake-jira/fake-jira.js'
import { flushTestValkey } from './valkey-test.js'
import { CliModule } from '../../src/cli/cli.module.js'
import { PrismaService } from '../../src/database/prisma.service.js'
import { JiraClient } from '../../src/import/jira/jira-client.js'
import { JiraImporter } from '../../src/import/jira/jira-importer.js'
import type { ImportOptions } from '../../src/import/jira/jira-importer.js'
import { JiraRequester } from '../../src/import/jira/jira-request.js'
import { MAIL_TRANSPORT } from '../../src/mail/mail.types.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'

export const USER_SUFFIX = '@jira-import.example.com'
export const PROJECT_KEYS = ['ORC', 'BEE']

/** Taille maximale d'une pièce jointe pendant ces tests : de quoi refuser les fichiers de 3000 octets du faux site. */
export const TEST_ATTACHMENT_CAP = 2_000

export type ImportHarness = {
  moduleRef: TestingModule
  prisma: PrismaService
  fake: FakeJira
  dir: string
  mail: FakeMailTransport
  /** Lance l'import contre le faux site ; `mapping` écrit le fichier de correspondance (compte Jira vers adresse ou null). */
  run: (
    options?: Partial<ImportOptions>,
    mapping?: Record<string, string | null>,
  ) => Promise<{ code: number; lines: string[] }>
  source: string
  reset: () => Promise<void>
  close: () => Promise<void>
}

/** Le fichier de correspondance habituel : trois comptes reliés ou laissés vides, un compte absent du fichier. */
export const STANDARD_MAPPING: Record<string, string | null> = {
  'acc-alice': ADDRESSES.alice,
  'acc-bob': ADDRESSES.bob,
  'acc-dan': null,
}

export const startHarness = async (
  overrides: Parameters<typeof startFakeJira>[0] = {},
): Promise<ImportHarness> => {
  const previousCap = process.env['ATTACHMENT_MAX_BYTES']
  process.env['ATTACHMENT_MAX_BYTES'] = String(TEST_ATTACHMENT_CAP)
  const mail = new FakeMailTransport()
  const moduleRef = await Test.createTestingModule({ imports: [CliModule] })
    .overrideProvider(MAIL_TRANSPORT)
    .useValue(mail)
    .compile()
  await moduleRef.init()
  const fake = await startFakeJira(overrides)
  const dir = await mkdtemp(join(tmpdir(), 'jalon-jira-import-'))
  const prisma = moduleRef.get(PrismaService)
  const source = `jira:${new URL(fake.origin).host}`

  const reset = async (): Promise<void> => {
    await prisma.project.deleteMany({ where: { key: { in: PROJECT_KEYS } } })
    await prisma.externalRef.deleteMany({ where: { source } })
    await prisma.user.deleteMany({ where: { email: { endsWith: USER_SUFFIX } } })
    await clearStoredFiles()
    await flushTestValkey(moduleRef.get(ValkeyService).client)
  }

  return {
    moduleRef,
    prisma,
    fake,
    dir,
    mail,
    source,
    reset,
    run: async (options = {}, mapping) => {
      const mappingPath = mapping === undefined ? null : join(dir, 'mapping.json')
      if (mapping !== undefined) {
        await writeFile(mappingPath as string, JSON.stringify(mapping))
      }
      const lines: string[] = []
      const requester = new JiraRequester({
        site: fake.origin,
        email: FAKE_EMAIL,
        token: FAKE_TOKEN,
        requestsPerSecond: 1000,
      })
      const code = await moduleRef.get(JiraImporter).run(
        new JiraClient(requester),
        {
          site: fake.origin,
          projects: [],
          mappingPath,
          mappingTemplatePath: null,
          apply: false,
          ...options,
        },
        (line) => lines.push(line),
      )

      return { code, lines }
    },
    close: async () => {
      await reset()
      await fake.close()
      await moduleRef.close()
      await rm(dir, { recursive: true, force: true })
      if (previousCap === undefined) {
        delete process.env['ATTACHMENT_MAX_BYTES']
      } else {
        process.env['ATTACHMENT_MAX_BYTES'] = previousCap
      }
    },
  }
}

/** Crée les comptes que le fichier de correspondance vise ; le compte de Bob est désactivé : tout statut convient. */
export const createJalonUsers = async (
  prisma: PrismaService,
): Promise<Record<'alice' | 'bob' | 'dan', string>> => {
  const make = async (
    email: string,
    displayName: string,
    status: 'active' | 'deactivated',
  ): Promise<string> => (await prisma.user.create({ data: { email, displayName, status } })).id

  return {
    alice: await make(ADDRESSES.alice, 'Alice Jalon', 'active'),
    bob: await make(ADDRESSES.bob, 'Bob Jalon', 'deactivated'),
    dan: await make(ADDRESSES.dan, 'Dan Jalon', 'active'),
  }
}
