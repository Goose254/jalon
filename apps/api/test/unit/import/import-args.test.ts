import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { UsageError, parseImportArgs } from '../../../src/cli/import-jira-args.js'
import { readMappingFile } from '../../../src/import/jira/mapping-file.js'

const BASE = ['--site', 'https://your-site.atlassian.net', '--email', 'importer@example.com']
const ENV = { JIRA_API_TOKEN: 'token-from-env' }

describe('parseImportArgs', () => {
  let dir: string

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'jalon-import-args-'))
  })

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('lit les options, le jeton de l environnement, et reste à blanc par défaut', () => {
    const invocation = parseImportArgs(
      [...BASE, '--projects', 'ORC, BEE', '--mapping', '/m.json'],
      ENV,
    )

    expect(invocation).toEqual({
      options: {
        site: 'https://your-site.atlassian.net',
        projects: ['ORC', 'BEE'],
        mappingPath: '/m.json',
        mappingTemplatePath: null,
        apply: false,
      },
      email: 'importer@example.com',
      token: 'token-from-env',
      requestsPerSecond: 5,
    })
  })

  it('lit le jeton d un fichier, de préférence à l environnement', async () => {
    const file = join(dir, 'token')
    await writeFile(file, ' token-from-file \n')

    expect(parseImportArgs([...BASE, '--token-file', file], ENV).token).toBe('token-from-file')
    expect(() => parseImportArgs([...BASE, '--token-file', join(dir, 'absent')], ENV)).toThrow(
      'The token file cannot be read.',
    )
  })

  it("ne prend jamais le jeton en argument, et n'affiche pas sa valeur", () => {
    for (const args of [['--token', 'abc'], ['--token=abc']]) {
      let message = ''
      try {
        parseImportArgs([...BASE, ...args], {})
      } catch (error) {
        expect(error).toBeInstanceOf(UsageError)
        message = (error as Error).message
      }
      expect(message).toContain('never accepted as an argument')
      expect(message).not.toContain('abc')
    }
  })

  it('exige un jeton, un courriel et un site en HTTPS (HTTP seulement en boucle locale)', () => {
    expect(() => parseImportArgs(BASE, {})).toThrow('No API token')
    expect(() => parseImportArgs(['--site', 'https://your-site.atlassian.net'], ENV)).toThrow(
      '--email is required',
    )
    expect(() =>
      parseImportArgs(
        ['--email', 'a@example.com', '--site', 'http://your-site.atlassian.net'],
        ENV,
      ),
    ).toThrow('--site must use https')
    expect(() => parseImportArgs(['--email', 'a@example.com'], ENV)).toThrow('--site must be')
    expect(
      parseImportArgs(['--email', 'a@example.com', '--site', 'http://127.0.0.1:8080/chemin'], ENV)
        .options.site,
    ).toBe('http://127.0.0.1:8080')
  })

  it('refuse un projet mal formé, une cadence hors bornes et une option inconnue', () => {
    expect(() => parseImportArgs([...BASE, '--projects', 'ORC" OR 1=1'], ENV)).toThrow(
      '--projects takes Jira project keys',
    )
    expect(() => parseImportArgs([...BASE, '--rate', '0'], ENV)).toThrow('--rate')
    expect(() => parseImportArgs([...BASE, '--rate', '99'], ENV)).toThrow('--rate')
    expect(() => parseImportArgs([...BASE, '--nope'], ENV)).toThrow(UsageError)
    expect(() => parseImportArgs([...BASE, 'extra'], ENV)).toThrow(UsageError)
  })

  it('refuse de tourner en production sans --yes-production, à blanc comme avec --apply', () => {
    const production = { ...ENV, NODE_ENV: 'production' }

    expect(() => parseImportArgs([...BASE, '--apply'], production)).toThrow('--yes-production')
    expect(() => parseImportArgs(BASE, production)).toThrow('--yes-production')
    expect(
      parseImportArgs([...BASE, '--apply', '--yes-production'], production).options.apply,
    ).toBe(true)
    expect(parseImportArgs([...BASE, '--yes-production'], production).options.apply).toBe(false)
    expect(
      parseImportArgs([...BASE, '--apply'], { ...ENV, NODE_ENV: 'development' }).options.apply,
    ).toBe(true)
  })
})

describe('readMappingFile', () => {
  it('lit les comptes, met les adresses en minuscules et garde null', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jalon-mapping-'))
    const path = join(dir, 'm.json')
    await writeFile(path, JSON.stringify({ 'acc-1': ' Alice@Example.com ', 'acc-2': null }))

    expect([...(await readMappingFile(path)).entries()]).toEqual([
      ['acc-1', 'alice@example.com'],
      ['acc-2', null],
    ])
    await rm(dir, { recursive: true, force: true })
  })

  it('refuse un fichier illisible ou d une autre forme, sans reprendre son contenu', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jalon-mapping-'))
    await writeFile(join(dir, 'bad.json'), '{"acc-1": 42, "secret": "x"}')
    await writeFile(join(dir, 'broken.json'), 'pas du json')

    await expect(readMappingFile(join(dir, 'bad.json'))).rejects.toThrow(/must be a JSON object/)
    await expect(readMappingFile(join(dir, 'bad.json'))).rejects.not.toThrow(/secret/)
    await expect(readMappingFile(join(dir, 'broken.json'))).rejects.toThrow(/not valid JSON/)
    await expect(readMappingFile(join(dir, 'absent.json'))).rejects.toThrow(/cannot be read/)
    await rm(dir, { recursive: true, force: true })
  })
})
