import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { parseConfluenceArgs } from '../../../src/cli/import-confluence-args.js'
import { UsageError } from '../../../src/cli/import-jira-args.js'
import { readConfluenceMapping } from '../../../src/import/confluence/confluence-mapping.js'
import { readMappingFile } from '../../../src/import/jira/mapping-file.js'

const BASE = ['--site', 'https://your-site.atlassian.net', '--email', 'importer@example.com']

describe('fichier de correspondance Confluence', () => {
  let dir: string
  const write = async (name: string, content: unknown): Promise<string> => {
    const path = join(dir, name)
    await writeFile(path, JSON.stringify(content))

    return path
  }

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'jalon-confluence-mapping-'))
  })

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('lit les trois sortes de cibles et la section des personnes, adresses en minuscules', async () => {
    const path = await write('full.json', {
      people: { 'acc-a': 'Alice@Example.com', 'acc-b': null },
      spaces: {
        TEAM: { project: 'ABC' },
        DOCS: { key: 'WIKI', name: 'Doc', description: 'Notes' },
        OLD: null,
      },
    })
    const mapping = await readConfluenceMapping(path)

    expect([...mapping.people]).toEqual([
      ['acc-a', 'alice@example.com'],
      ['acc-b', null],
    ])
    expect(mapping.spaces.get('TEAM')).toEqual({ kind: 'project', projectKey: 'ABC' })
    expect(mapping.spaces.get('DOCS')).toEqual({
      kind: 'space',
      key: 'WIKI',
      name: 'Doc',
      description: 'Notes',
    })
    expect(mapping.spaces.get('OLD')).toEqual({ kind: 'skip' })
  })

  it('sert aussi à l import Jira : la section des personnes est lue, la liste seule reste valable', async () => {
    const sections = await write('sections.json', {
      people: { 'acc-a': 'a@example.com' },
      spaces: { X: null },
    })
    const flat = await write('flat.json', { 'acc-a': 'a@example.com' })

    expect([...(await readMappingFile(sections))]).toEqual([['acc-a', 'a@example.com']])
    expect([...(await readMappingFile(flat))]).toEqual([['acc-a', 'a@example.com']])
    const confluence = await readConfluenceMapping(flat)
    expect(confluence.people.size).toBe(1)
    expect(confluence.spaces.size).toBe(0)
  })

  it('refuse une cible mal formée, une clé invalide et deux espaces vers une même cible, sans citer de valeur', async () => {
    for (const spaces of [
      { A: { project: 'bad key' } },
      { A: { key: 'lower', name: 'x' } },
      { A: { key: 'ABC' } },
      { A: { project: 'ABC', extra: 1 } },
      { A: 'ABC' },
    ]) {
      await expect(readConfluenceMapping(await write('bad.json', { spaces }))).rejects.toThrow(
        /"spaces" section must map/,
      )
    }
    await expect(
      readConfluenceMapping(
        await write('twice.json', {
          spaces: { A: { project: 'ABC' }, B: { key: 'ABC', name: 'x' } },
        }),
      ),
    ).rejects.toThrow('two Confluence spaces to ABC')
  })

  it('sans fichier, personne n est relié et aucun espace n est nommé', async () => {
    const mapping = await readConfluenceMapping(null)

    expect(mapping.people.size + mapping.spaces.size).toBe(0)
  })
})

describe('parseConfluenceArgs', () => {
  it('lit les options, reste à blanc par défaut et prend le jeton de l environnement', () => {
    const invocation = parseConfluenceArgs(
      [
        ...BASE,
        '--spaces',
        'DOCS, ORCH',
        '--mapping',
        '/m.json',
        '--versions',
        '3',
        '--include-restricted',
      ],
      { CONFLUENCE_API_TOKEN: 'from-confluence', JIRA_API_TOKEN: 'from-jira' },
    )

    expect(invocation).toEqual({
      options: {
        site: 'https://your-site.atlassian.net',
        spaces: ['DOCS', 'ORCH'],
        mappingPath: '/m.json',
        mappingTemplatePath: null,
        apply: false,
        includeArchived: false,
        includeRestricted: true,
        overwriteEdited: false,
        versions: 3,
      },
      email: 'importer@example.com',
      token: 'from-confluence',
      requestsPerSecond: 5,
    })
    expect(parseConfluenceArgs(BASE, { JIRA_API_TOKEN: 'from-jira' }).token).toBe('from-jira')
  })

  it('refuse un jeton en argument, une adresse en clair, des bornes hors limites et l absence de jeton', () => {
    const env = { CONFLUENCE_API_TOKEN: 't' }

    expect(() => parseConfluenceArgs([...BASE, '--token', 'x'], env)).toThrow(
      'never accepted as an argument',
    )
    expect(() =>
      parseConfluenceArgs(['--site', 'http://example.com', '--email', 'a@b.c'], env),
    ).toThrow('--site must use https')
    expect(() => parseConfluenceArgs([...BASE, '--versions', '99'], env)).toThrow('--versions')
    expect(() => parseConfluenceArgs([...BASE, '--rate', '0'], env)).toThrow('--rate')
    expect(() => parseConfluenceArgs([...BASE, '--spaces', 'a b'], env)).toThrow('--spaces')
    expect(() => parseConfluenceArgs(BASE, {})).toThrow(UsageError)
    expect(() => parseConfluenceArgs(BASE, {})).toThrow('CONFLUENCE_API_TOKEN or JIRA_API_TOKEN')
    expect(() => parseConfluenceArgs(BASE, { ...env, NODE_ENV: 'production' })).toThrow(
      '--yes-production',
    )
  })
})
