// -- Imports bibliothèques --
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

// -- Imports internes --
import type { ImportOptions } from '../import/jira/jira-importer.js'

export const IMPORT_USAGE = [
  'Usage: cli import:jira --site <https://your-site.atlassian.net> --email <address> [options]',
  '  --projects KEY,KEY       projects to read (default: every project the account can see)',
  '  --mapping <file>         JSON file: Jira account id -> address of a Jalon user, or null',
  '  --mapping-template <f>   write a mapping file listing the accounts seen, all set to null',
  '  --token-file <file>      read the API token from this file instead of JIRA_API_TOKEN',
  '  --rate <n>               requests per second to Jira (default 5, at most 50)',
  '  --apply                  write to Jalon (without it: a dry run that writes nothing)',
  '  --yes-production         required when NODE_ENV=production',
].join('\n')

export type ImportInvocation = {
  options: ImportOptions
  email: string
  token: string
  requestsPerSecond: number
}

/** Une erreur d'usage : son message est affiché tel quel, avec le rappel d'usage. */
export class UsageError extends Error {}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{0,254}$/

/** L'origine du site : HTTPS (HTTP seulement vers la boucle locale), sans chemin. */
export const siteOrigin = (value: string | undefined, product = 'Jira'): string => {
  let url: URL
  try {
    url = new URL(value ?? '')
  } catch {
    throw new UsageError(
      `--site must be the address of your ${product} site, for example https://your-site.atlassian.net.`,
    )
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK.has(url.hostname))) {
    throw new UsageError('--site must use https.')
  }

  return url.origin
}

/** Le jeton : celui du fichier, sinon le premier non vide des variables d'environnement données. */
export const readToken = (
  file: string | undefined,
  env: Record<string, string | undefined>,
  variables: readonly string[] = ['JIRA_API_TOKEN'],
): string => {
  let token: string | undefined
  if (file !== undefined) {
    try {
      token = readFileSync(file, 'utf8').trim()
    } catch {
      throw new UsageError('The token file cannot be read.')
    }
  } else {
    token = variables
      .map((name) => env[name]?.trim())
      .find((value) => value !== undefined && value !== '')
  }
  if (token === undefined || token === '') {
    throw new UsageError(`No API token: set ${variables.join(' or ')} or pass --token-file.`)
  }

  return token
}

/** Lit les arguments de `import:jira` ; le jeton ne se passe jamais en argument. */
export const parseImportArgs = (
  argv: readonly string[],
  env: Record<string, string | undefined>,
): ImportInvocation => {
  if (argv.some((arg) => arg === '--token' || arg.startsWith('--token='))) {
    throw new UsageError(
      'The token is never accepted as an argument: use JIRA_API_TOKEN or --token-file.',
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
        projects: { type: 'string' },
        mapping: { type: 'string' },
        'mapping-template': { type: 'string' },
        'token-file': { type: 'string' },
        rate: { type: 'string' },
        apply: { type: 'boolean' },
        'yes-production': { type: 'boolean' },
      },
    }).values
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : 'Invalid arguments.')
  }
  const email = typeof values['email'] === 'string' ? values['email'].trim() : ''
  if (email === '') {
    throw new UsageError('--email is required.')
  }
  const projects =
    typeof values['projects'] === 'string'
      ? values['projects']
          .split(',')
          .map((key) => key.trim())
          .filter((key) => key !== '')
      : []
  if (projects.some((key) => !PROJECT_KEY.test(key))) {
    throw new UsageError('--projects takes Jira project keys: capitals, digits and underscores.')
  }
  const rate = values['rate'] === undefined ? 5 : Number(values['rate'])
  if (!Number.isInteger(rate) || rate < 1 || rate > 50) {
    throw new UsageError('--rate must be a whole number from 1 to 50.')
  }
  const apply = values['apply'] === true
  if (env['NODE_ENV'] === 'production' && values['yes-production'] !== true) {
    throw new UsageError('Refusing to run with NODE_ENV=production without --yes-production.')
  }
  const string = (name: string): string | null =>
    typeof values[name] === 'string' ? (values[name] as string) : null

  return {
    options: {
      site: siteOrigin(string('site') ?? undefined),
      projects,
      mappingPath: string('mapping'),
      mappingTemplatePath: string('mapping-template'),
      apply,
    },
    email,
    token: readToken(string('token-file') ?? undefined, env),
    requestsPerSecond: rate,
  }
}
