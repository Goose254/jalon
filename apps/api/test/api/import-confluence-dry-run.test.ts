import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
  PROJECT_KEY,
  STANDALONE_KEY,
  STANDARD_MAPPING,
  startConfluenceHarness,
} from '../support/confluence-import.js'
import type { ConfluenceHarness } from '../support/confluence-import.js'
import { FAKE_TOKEN } from '../support/fake-confluence/fake-confluence.js'

describe('import Confluence : rapport à blanc', () => {
  let h: ConfluenceHarness
  let output: string
  let counts: { spaces: number; pages: number; attachments: number; refs: number; users: number }

  const count = async (): Promise<typeof counts> => ({
    spaces: await h.prisma.space.count(),
    pages: await h.prisma.page.count(),
    attachments: await h.prisma.pageAttachment.count(),
    refs: await h.prisma.externalRef.count(),
    users: await h.prisma.user.count(),
  })

  beforeAll(async () => {
    h = await startConfluenceHarness()
    await h.reset()
    await h.seed()
    counts = await count()
    const result = await h.run({}, STANDARD_MAPPING)
    expect(result.code).toBe(0)
    output = result.lines.join('\n')
  })

  afterAll(async () => {
    await h.close()
  })

  it('n écrit rien : ni espace, ni page, ni pièce jointe, ni référence, ni compte', async () => {
    expect(await count()).toEqual(counts)
    expect(output).toContain('dry run, nothing is written')
    expect(await h.prisma.space.findUnique({ where: { key: STANDALONE_KEY } })).toBeNull()
  })

  it('ne lit que le site configuré, en GET, avec le jeton, sans jamais le répéter dans le rapport', () => {
    expect(h.fake.requests.length).toBeGreaterThan(20)
    expect(h.fake.requests.every((request) => request.method === 'GET' && request.authorized)).toBe(
      true,
    )
    expect(output).not.toContain(FAKE_TOKEN)
  })

  it('compte les espaces écartés : personnel, archivé, système, sans correspondance, mis à null', () => {
    expect(output).toContain('personal spaces (never imported): 1')
    expect(output).toContain('archived (add --include-archived): 1')
    expect(output).toContain(
      'not in the mapping file (nothing is imported that it does not name): NOMAP',
    )
    expect(output).toContain('set to null in the mapping file: SKIP')
    expect(output).not.toContain('== Space ~')
    expect(output).not.toContain('== Space OLDS')
  })

  it('décrit chaque espace retenu : cible, pages, profondeur, pièces jointes', () => {
    expect(output).toContain(`== Space DOCS -> standalone space ${STANDALONE_KEY} ==`)
    expect(output).toContain(`== Space ORCH -> knowledge base of project ${PROJECT_KEY} ==`)
    // Accueil, Archives, Guide, Orpheline, Modifiée à la main, Réservée absente (restreinte) : cinq pages retenues.
    expect(output).toMatch(/Pages: 8 read, 5 kept, depth 2/)
    expect(output).toContain('Pages to create: 5, to update: 0, unchanged: 0')
    // schema.png, notes.txt et disparu.bin sont à importer ; gros.bin dépasse la taille permise.
    expect(output).toContain('Attachments: 3 to import')
    expect(output).toContain('attachments over the size limit, skipped: 1')
  })

  it('compte les macros sans équivalent par nom et les constats de conversion', () => {
    expect(output).toContain('chart: 1')
    expect(output).toContain('external images, kept as links: 1')
    expect(output).toContain('links to pages that are not imported, kept as text: 1')
    expect(output).toContain('Jira issue references to tickets not found in Jalon, kept as text: 1')
  })

  it('rapporte les restrictions sans les appliquer, par identifiant et sans titre', () => {
    expect(output).toContain(
      'Restricted pages: 2 (1 with every restricted person mapped, 1 not), not imported',
    )
    expect(output).toContain('pages skipped, restricted in Confluence: 2')
    expect(output).toContain(
      'pages and folders skipped with a restricted page or folder above them: 1',
    )
    expect(output).not.toContain('Secret')
    expect(output).not.toContain('Réservée')
  })

  it('liste les personnes vues avec leur état de correspondance, sans titre ni contenu de page', () => {
    expect(output).toContain('Alice Martin: mapped')
    expect(output).toContain('Carol Unmapped: not in the mapping file')
    expect(output).not.toContain('Bienvenue')
    expect(output).not.toContain('Accueil')
    expect(output).not.toContain('Runbook')
  })

  it('bloque un espace dont la cible est invalide, sans toucher aux autres', async () => {
    const result = await h.run(
      {},
      {
        ...STANDARD_MAPPING,
        spaces: { DOCS: { project: 'NOPE' }, ORCH: { project: PROJECT_KEY } },
      },
    )

    expect(result.code).toBe(1)
    const text = result.lines.join('\n')
    expect(text).toContain('the project NOPE does not exist in Jalon')
    expect(text).toContain('== Space ORCH')
  })

  it('refuse deux espaces vers la même cible et une adresse sans compte', async () => {
    await expect(
      h.run({}, { spaces: { DOCS: { project: PROJECT_KEY }, ORCH: { project: PROJECT_KEY } } }),
    ).rejects.toThrow(`two Confluence spaces to ${PROJECT_KEY}`)
    await expect(
      h.run({}, { people: { 'acc-alice': 'nobody@confluence-import.example.com' } }),
    ).rejects.toThrow('acc-alice')
  })
})
