/*
 * L'import Confluence : lit les espaces que le fichier de correspondance nomme, en dresse le plan, puis (avec `apply`)
 * l'écrit. Sans `apply`, rien n'est écrit : seules des lectures partent vers la base et vers Confluence. Les espaces
 * personnels ne sont jamais importés, quoi que dise le fichier. L'import n'accorde rien à personne et ne crée aucune
 * restriction ; les restrictions de Confluence sont rapportées, jamais appliquées.
 */

// -- Imports bibliothèques --
import { writeFile } from 'node:fs/promises'

import { Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import { analyseSpace } from './confluence-analyse.js'
import { writeBodies, writeStructure } from './confluence-apply.js'
import type { ApplyRun, WriteStats } from './confluence-apply.js'
import { ConfluenceClient } from './confluence-client.js'
import { PageIndex } from './confluence-index.js'
import { readConfluenceMapping } from './confluence-mapping.js'
import { PeopleDirectory } from './confluence-people.js'
import { planSpace } from './confluence-plan.js'
import type { PlanRun } from './confluence-plan.js'
import { renderReport } from './confluence-report.js'
import type { ConfluenceSpace } from './confluence-schemas.js'
import { ConfluenceStateRepo } from './confluence-state.repo.js'
import type { ExistingSpace } from './confluence-state.repo.js'
import type { SkippedSpaces, SpaceOutcome, SpaceTarget } from './confluence-types.js'
import { ConfluenceWriteRepo } from './confluence-write.repo.js'
import { AttachmentStorage } from '../../attachments/attachment-storage.js'
import { PageContentWriter } from '../../collab/page-content-writer.js'
import { PageVersionWriter } from '../../collab/page-version-writer.js'
import { APP_CONFIG } from '../../config/config.module.js'
import type { Env } from '../../config/env.js'
import { ImportRefusal, safeMessage } from '../jira/jira-errors.js'
import { JiraStateRepo } from '../jira/jira-state.repo.js'
import { resolvePeopleMapping } from '../jira/people-mapping.js'
import { People } from '../jira/people.js'

export type ConfluenceOptions = {
  /** Origine du site Atlassian. */
  site: string
  /** Clés d'espaces demandées ; vide pour tous ceux que le fichier de correspondance nomme. */
  spaces: string[]
  mappingPath: string | null
  /** Où écrire un modèle de fichier de correspondance (personnes vues et espaces trouvés, tous à `null`). */
  mappingTemplatePath: string | null
  apply: boolean
  includeArchived: boolean
  includeRestricted: boolean
  overwriteEdited: boolean
  /** Nombre de versions antérieures gardées par page ; 0 pour la version courante seule. */
  versions: number
}

type Print = (line: string) => void

type Importable = {
  space: ConfluenceSpace
  target: Exclude<SpaceTarget, { kind: 'skip' }>
  existing: ExistingSpace | null
  blockers: string[]
}

/** Types d'espaces que l'import ne regarde jamais : ni personnels, ni propres à Confluence. */
const SYSTEM_TYPES = new Set(['system', 'onboarding', 'xflow_sample_space'])

@Injectable()
export class ConfluenceImporter {
  constructor(
    private readonly state: ConfluenceStateRepo,
    private readonly users: JiraStateRepo,
    private readonly writer: ConfluenceWriteRepo,
    private readonly storage: AttachmentStorage,
    private readonly contents: PageContentWriter,
    private readonly versionWriter: PageVersionWriter,
    @Inject(APP_CONFIG) private readonly config: Pick<Env, 'ATTACHMENT_MAX_BYTES'>,
  ) {}

  /** Exécute l'import ; rend le code de sortie : 0 quand tout s'est passé, 1 quand un espace bloque ou échoue. */
  async run(client: ConfluenceClient, options: ConfluenceOptions, print: Print): Promise<number> {
    await client.checkCredentials()
    const found = await client.spaces()
    const missing = options.spaces.filter((key) => !found.some((space) => space.key === key))
    if (missing.length > 0) {
      throw new ImportRefusal(`Space not found: ${missing.join(', ')}.`)
    }
    const mapping = await readConfluenceMapping(options.mappingPath)
    const resolved = await resolvePeopleMapping(this.users, mapping.people, 'Atlassian')
    const people = new People(resolved)
    const source = `confluence:${new URL(options.site).host}`
    const skipped: SkippedSpaces = {
      personal: 0,
      archived: 0,
      system: 0,
      unmapped: [],
      skippedByMapping: [],
      outsideSelection: 0,
    }
    const importable = await this.select(found, mapping.spaces, options, skipped)
    const run: PlanRun = {
      client,
      state: this.state,
      directory: new PeopleDirectory(client, people),
      source,
      includeRestricted: options.includeRestricted,
      overwriteEdited: options.overwriteEdited,
      attachmentMaxBytes: this.config.ATTACHMENT_MAX_BYTES,
    }
    const index = new PageIndex()
    const outcomes: SpaceOutcome[] = []
    for (const entry of importable) {
      const plan = await planSpace(run, entry.space, entry.target, entry.blockers, print)
      index.add(plan)
      outcomes.push({
        plan,
        status: plan.blockers.length > 0 ? 'blocked' : 'ready',
        failure: null,
        written: null,
      })
    }
    const env = {
      siteOrigin: options.site,
      directory: run.directory,
      state: this.state,
      index,
      placeholder: !options.apply,
    }
    if (options.apply) {
      await this.apply({ ...run, ...this.writes(env, options) }, importable, outcomes, print)
    } else {
      for (const outcome of outcomes.filter((entry) => entry.status === 'ready')) {
        await analyseSpace(run, env, outcome.plan, print)
      }
    }
    renderReport(outcomes, skipped, people, options).forEach(print)
    if (options.mappingTemplatePath !== null) {
      await this.writeTemplate(options.mappingTemplatePath, people, found)
      print('A mapping template was written, in the order of the people list above.')
    }

    return outcomes.some((entry) => entry.status === 'blocked' || entry.status === 'failed') ? 1 : 0
  }

  private writes(
    env: ApplyRun['convert'],
    options: ConfluenceOptions,
  ): Omit<ApplyRun, keyof PlanRun> {
    return {
      write: this.writer,
      storage: this.storage,
      contents: this.contents,
      versionWriter: this.versionWriter,
      convert: env,
      versions: options.versions,
    }
  }

  /** Les espaces à importer, avec ce qui les bloquerait ; le reste est compté dans `skipped`. */
  private async select(
    found: readonly ConfluenceSpace[],
    targets: ReadonlyMap<string, SpaceTarget>,
    options: ConfluenceOptions,
    skipped: SkippedSpaces,
  ): Promise<Importable[]> {
    const chosen: Importable[] = []
    for (const space of found) {
      const target = targets.get(space.key)
      if (space.type === 'personal') {
        skipped.personal += 1
      } else if (SYSTEM_TYPES.has(space.type)) {
        skipped.system += 1
      } else if (options.spaces.length > 0 && !options.spaces.includes(space.key)) {
        skipped.outsideSelection += 1
      } else if (space.status !== 'current' && !options.includeArchived) {
        skipped.archived += 1
      } else if (target === undefined) {
        skipped.unmapped.push(space.key)
      } else if (target.kind === 'skip') {
        skipped.skippedByMapping.push(space.key)
      } else {
        chosen.push({ space, target, ...(await this.check(target)) })
      }
    }

    return chosen
  }

  /** L'espace de Jalon visé, s'il existe, et ce qui empêche de l'utiliser. */
  private async check(
    target: Exclude<SpaceTarget, { kind: 'skip' }>,
  ): Promise<{ existing: ExistingSpace | null; blockers: string[] }> {
    if (target.kind === 'project') {
      const existing = await this.state.knowledgeBase(target.projectKey)

      return {
        existing,
        blockers:
          existing === null ? [`the project ${target.projectKey} does not exist in Jalon`] : [],
      }
    }
    const existing = await this.state.spaceByKey(target.key)

    return {
      existing,
      blockers:
        existing !== null && existing.projectId !== null
          ? [
              `the key ${target.key} belongs to a project: map the space to { "project": "${target.key}" } instead`,
            ]
          : [],
    }
  }

  /** Structure de tous les espaces d'abord, corps ensuite : un lien entre espaces trouve alors sa cible. */
  private async apply(
    run: ApplyRun,
    importable: readonly Importable[],
    outcomes: readonly SpaceOutcome[],
    print: Print,
  ): Promise<void> {
    const stats = new Map<SpaceOutcome, WriteStats>()
    for (const outcome of outcomes.filter((entry) => entry.status === 'ready')) {
      const existing =
        importable.find((entry) => entry.space.id === outcome.plan.space.id)?.existing ?? null
      const own: WriteStats = {
        spaceId: '',
        spaceCreated: false,
        pagesCreated: 0,
        foldersCreated: 0,
        pagesUpdated: 0,
        attachments: 0,
        versions: 0,
        failures: 0,
        firstFailure: null,
      }
      stats.set(outcome, own)
      try {
        await writeStructure(run, outcome.plan, existing, own)
        print(`${outcome.plan.space.key}: structure written`)
      } catch (error) {
        outcome.status = 'failed'
        outcome.failure = safeMessage(error)
      }
    }
    for (const [outcome, own] of stats) {
      if (outcome.status !== 'ready') {
        continue
      }
      await writeBodies(run, outcome.plan, own)
      print(`${outcome.plan.space.key}: bodies written`)
      outcome.status = own.failures > 0 ? 'failed' : 'imported'
      outcome.failure =
        own.failures > 0 ? `${own.failures} pages failed, first: ${own.firstFailure}` : null
      outcome.written = `${own.spaceCreated ? 'space created, ' : ''}${own.pagesCreated} pages created, ${own.pagesUpdated} updated, ${own.attachments} attachments, ${own.versions} versions, ${own.foldersCreated} folders created`
    }
  }

  private async writeTemplate(
    path: string,
    people: People,
    found: readonly ConfluenceSpace[],
  ): Promise<void> {
    const template = {
      people: Object.fromEntries(people.entries().map((person) => [person.accountId, null])),
      spaces: Object.fromEntries(
        found
          .filter((space) => space.type !== 'personal' && !SYSTEM_TYPES.has(space.type))
          .map((space) => [space.key, null]),
      ),
    }
    await writeFile(path, `${JSON.stringify(template, null, 2)}\n`, { mode: 0o600 })
  }
}
