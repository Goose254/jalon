// -- Imports bibliothèques --
import { parseArgs } from 'node:util'

// -- Imports internes --
import { UsageError, readToken, siteOrigin } from './import-jira-args.js'
import type { ConfluenceOptions } from '../import/confluence/confluence-importer.js'

export const CONFLUENCE_USAGE = [
  'Usage: cli import:confluence --site <https://your-site.atlassian.net> --email <address> [options]',
  '  --mapping <file>         JSON file: "people" (Atlassian account id -> address of a Jalon user, or null)',
  '                           and "spaces" (Confluence space key -> { "project": KEY }, { "key": KEY, "name": NAME } or null)',
  '  --mapping-template <f>   write a mapping file listing the people and spaces seen, all set to null',
  '  --spaces KEY,KEY         only these Confluence spaces (default: every space the mapping file names)',
  '  --include-archived       also import archived spaces',
  '  --include-restricted     also import pages restricted in Confluence (restrictions are NOT applied)',
  '  --overwrite-edited       update pages edited in Jalon since the import (default: leave them alone)',
  '  --versions <n>           keep the n latest earlier versions of each page as page versions (default 0)',
  '  --token-file <file>      read the API token from this file instead of CONFLUENCE_API_TOKEN or JIRA_API_TOKEN',
  '  --rate <n>               requests per second to Confluence (default 5, at most 50)',
  '  --apply                  write to Jalon (without it: a dry run that writes nothing)',
  '  --yes-production         required when NODE_ENV=production',
].join('\n')

export type ConfluenceInvocation = {
  options: ConfluenceOptions
  email: string
  token: string
  requestsPerSecond: number
}

const SPACE_KEY = /^[A-Za-z0-9][A-Za-z0-9_-]{0,254}$/
const VERSIONS_MAX = 50

/** Lit les arguments de `import:confluence` ; le jeton ne se passe jamais en argument. */
export const parseConfluenceArgs = (
  argv: readonly string[],
  env: Record<string, string | undefined>,
): ConfluenceInvocation => {
  if (argv.some((arg) => arg === '--token' || arg.startsWith('--token='))) {
    throw new UsageError(
      'The token is never accepted as an argument: use CONFLUENCE_API_TOKEN, JIRA_API_TOKEN or --token-file.',
    )
  }
  let values: ReturnType<typeof parseArgs>['values']
  try {
    values = parseArgs({
      args: [...argv],
      strict: true,
      allowPositionals: false,
      options: {
        site: { type: 'string' },
        email: { type: 'string' },
        spaces: { type: 'string' },
        mapping: { type: 'string' },
        'mapping-template': { type: 'string' },
        'token-file': { type: 'string' },
        rate: { type: 'string' },
        versions: { type: 'string' },
        apply: { type: 'boolean' },
        'include-archived': { type: 'boolean' },
        'include-restricted': { type: 'boolean' },
        'overwrite-edited': { type: 'boolean' },
        'yes-production': { type: 'boolean' },
      },
    }).values
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : 'Invalid arguments.')
  }
  const string = (name: string): string | null =>
    typeof values[name] === 'string' ? (values[name] as string) : null
  const email = string('email')?.trim() ?? ''
  if (email === '') {
    throw new UsageError('--email is required.')
  }
  const spaces = (string('spaces') ?? '')
    .split(',')
    .map((key) => key.trim())
    .filter((key) => key !== '')
  if (spaces.some((key) => !SPACE_KEY.test(key))) {
    throw new UsageError(
      '--spaces takes Confluence space keys: letters, digits, dashes and underscores.',
    )
  }
  const rate = values['rate'] === undefined ? 5 : Number(values['rate'])
  if (!Number.isInteger(rate) || rate < 1 || rate > 50) {
    throw new UsageError('--rate must be a whole number from 1 to 50.')
  }
  const versions = values['versions'] === undefined ? 0 : Number(values['versions'])
  if (!Number.isInteger(versions) || versions < 0 || versions > VERSIONS_MAX) {
    throw new UsageError(`--versions must be a whole number from 0 to ${VERSIONS_MAX}.`)
  }
  if (env['NODE_ENV'] === 'production' && values['yes-production'] !== true) {
    throw new UsageError('Refusing to run with NODE_ENV=production without --yes-production.')
  }

  return {
    options: {
      site: siteOrigin(string('site') ?? undefined, 'Confluence'),
      spaces,
      mappingPath: string('mapping'),
      mappingTemplatePath: string('mapping-template'),
      apply: values['apply'] === true,
      includeArchived: values['include-archived'] === true,
      includeRestricted: values['include-restricted'] === true,
      overwriteEdited: values['overwrite-edited'] === true,
      versions,
    },
    email,
    token: readToken(string('token-file') ?? undefined, env, [
      'CONFLUENCE_API_TOKEN',
      'JIRA_API_TOKEN',
    ]),
    requestsPerSecond: rate,
  }
}
