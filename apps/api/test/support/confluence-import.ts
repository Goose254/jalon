import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Test } from '@nestjs/testing'
import type { TestingModule } from '@nestjs/testing'

import { FakeMailTransport } from './accounts.js'
import { clearStoredFiles } from './content.js'
import { ADDRESSES } from './fake-confluence/fake-confluence-data.js'
import { FAKE_EMAIL, FAKE_TOKEN, startFakeConfluence } from './fake-confluence/fake-confluence.js'
import type { FakeConfluence } from './fake-confluence/fake-confluence.js'
import { flushTestValkey } from './valkey-test.js'
import { CliModule } from '../../src/cli/cli.module.js'
import { PrismaService } from '../../src/database/prisma.service.js'
import { ConfluenceClient } from '../../src/import/confluence/confluence-client.js'
import { ConfluenceImporter } from '../../src/import/confluence/confluence-importer.js'
import type { ConfluenceOptions } from '../../src/import/confluence/confluence-importer.js'
import { JiraRequester } from '../../src/import/jira/jira-request.js'
import { MAIL_TRANSPORT } from '../../src/mail/mail.types.js'
import { createKnowledgeBase } from '../../src/spaces/knowledge-base.repo.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'
import { seedProjectWorkflow } from '../../src/workflow/workflow-seed.repo.js'

export const USER_SUFFIX = '@confluence-import.example.com'
export const PROJECT_KEY = 'ORC'
export const STANDALONE_KEY = 'WIKI'

/** Taille maximale d'une pièce jointe pendant ces tests : de quoi refuser le fichier de 3000 octets du faux site. */
export const TEST_ATTACHMENT_CAP = 2_000

export type MappingFile = {
  people?: Record<string, string | null>
  spaces?: Record<string, unknown>
}

/** Le fichier de correspondance habituel : deux espaces nommés, un écarté, trois comptes dont un laissé vide. */
export const STANDARD_MAPPING: MappingFile = {
  people: { 'acc-alice': ADDRESSES.alice, 'acc-bob': ADDRESSES.bob, 'acc-dan': null },
  spaces: {
    DOCS: { key: STANDALONE_KEY, name: 'Documentation inventée' },
    ORCH: { project: PROJECT_KEY },
    OLDS: { key: 'OLDS', name: 'Archive inventée' },
    '~acc-erin': { key: 'ERIN', name: 'Personnel' },
    SKIP: null,
  },
}

export type ConfluenceHarness = {
  moduleRef: TestingModule
  prisma: PrismaService
  fake: FakeConfluence
  dir: string
  source: string
  /** Lance l'import contre le faux site ; `mapping` écrit le fichier de correspondance. */
  run: (
    options?: Partial<ConfluenceOptions>,
    mapping?: MappingFile,
  ) => Promise<{ code: number; lines: string[] }>
  /** Crée le projet `ORC` (avec sa base de connaissances et deux tickets) et les comptes du fichier de correspondance. */
  seed: () => Promise<{ alice: string; bob: string; projectId: string }>
  reset: () => Promise<void>
  close: () => Promise<void>
}

export const startConfluenceHarness = async (): Promise<ConfluenceHarness> => {
  const previousCap = process.env['ATTACHMENT_MAX_BYTES']
  process.env['ATTACHMENT_MAX_BYTES'] = String(TEST_ATTACHMENT_CAP)
  const mail = new FakeMailTransport()
  const moduleRef = await Test.createTestingModule({ imports: [CliModule] })
    .overrideProvider(MAIL_TRANSPORT)
    .useValue(mail)
    .compile()
  await moduleRef.init()
  const fake = await startFakeConfluence()
  const dir = await mkdtemp(join(tmpdir(), 'jalon-confluence-import-'))
  const prisma = moduleRef.get(PrismaService)
  const source = `confluence:${new URL(fake.origin).host}`

  const reset = async (): Promise<void> => {
    await prisma.space.deleteMany({ where: { key: { in: [STANDALONE_KEY, 'OLDS', 'ERIN'] } } })
    await prisma.project.deleteMany({ where: { key: PROJECT_KEY } })
    await prisma.externalRef.deleteMany({ where: { source } })
    await prisma.user.deleteMany({ where: { email: { endsWith: USER_SUFFIX } } })
    await clearStoredFiles()
    await flushTestValkey(moduleRef.get(ValkeyService).client)
    fake.reset()
  }

  return {
    moduleRef,
    prisma,
    fake,
    dir,
    source,
    reset,
    seed: async () => {
      const make = async (email: string, displayName: string): Promise<string> =>
        (await prisma.user.create({ data: { email, displayName, status: 'active' } })).id
      const alice = await make(ADDRESSES.alice, 'Alice Jalon')
      const bob = await make(ADDRESSES.bob, 'Bob Jalon')
      const project = await prisma.project.create({
        data: { key: PROJECT_KEY, name: 'Orchard' },
      })
      await prisma.$transaction(async (tx) => {
        await createKnowledgeBase(tx, { ...project, archivedAt: null })
        await seedProjectWorkflow(tx, project.id)
      })
      const type = await prisma.issueType.findFirstOrThrow({ where: { projectId: project.id } })
      const status = await prisma.issueStatus.findFirstOrThrow({ where: { projectId: project.id } })
      await prisma.issue.createMany({
        data: [1, 2].map((number) => ({
          projectId: project.id,
          number,
          typeId: type.id,
          statusId: status.id,
          title: `Ticket inventé ${number}`,
        })),
      })

      return { alice, bob, projectId: project.id }
    },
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
        service: 'Confluence',
      })
      const code = await moduleRef.get(ConfluenceImporter).run(
        new ConfluenceClient(requester),
        {
          site: fake.origin,
          spaces: [],
          mappingPath,
          mappingTemplatePath: null,
          apply: false,
          includeArchived: false,
          includeRestricted: false,
          overwriteEdited: false,
          versions: 0,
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
