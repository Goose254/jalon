/*
 * L'import Jira : lit chaque projet demandé, en dresse le plan, puis (avec `apply`) l'écrit en une transaction.
 * Sans `apply`, rien n'est écrit : seules des lectures partent vers la base et vers Jira.
 */

// -- Imports bibliothèques --
import { writeFile } from 'node:fs/promises'

import { Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import type { Tally } from './adf/adf-types.js'
import { Findings } from './findings.js'
import { downloadAttachments } from './jira-attachments.js'
import { JiraClient } from './jira-client.js'
import { ImportRefusal, safeMessage } from './jira-errors.js'
import { fetchIssues } from './jira-fetch.js'
import { classifyFields } from './jira-fields.js'
import { planProject } from './jira-plan.js'
import { renderReport } from './jira-report.js'
import type { ProjectOutcome } from './jira-report.js'
import type { JiraProject } from './jira-schemas.js'
import { JiraStateRepo } from './jira-state.repo.js'
import { JiraWriteRepo } from './jira-write.repo.js'
import type { WriteStats } from './jira-write.repo.js'
import type { HistoryDrop } from './map-history.js'
import type { MapEnv } from './map-issue.js'
import { readMappingFile } from './mapping-file.js'
import { People } from './people.js'
import { AttachmentStorage } from '../../attachments/attachment-storage.js'
import { APP_CONFIG } from '../../config/config.module.js'
import type { Env } from '../../config/env.js'

export type ImportOptions = {
  /** Origine du site Jira. */
  site: string
  /** Clés demandées ; vide pour tous les projets visibles. */
  projects: string[]
  mappingPath: string | null
  /** Où écrire un modèle de fichier de correspondance (comptes Jira vus, tous à `null`). */
  mappingTemplatePath: string | null
  apply: boolean
}

type Print = (line: string) => void

/** Ce qu'on peut dire d'une erreur sans risquer d'y reprendre du contenu : un message sûr et, pour la base, son code. */
const describeFailure = (error: unknown): string => {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? ` ${String(error.code)}` : ''

  return `${safeMessage(error).replace(/\.$/, '')}${code}; the project was rolled back`
}

const summary = (stats: WriteStats): string =>
  [
    `${stats.issues} tickets, ${stats.comments} comments, ${stats.attachments} attachments, ${stats.links} links` +
      `${stats.pendingLinks > 0 ? ` (${stats.pendingLinks} left for later: the other ticket is not imported yet)` : ''}`,
    `${stats.changes} history entries`,
    ...(stats.droppedValues > 0
      ? [`${stats.droppedValues} custom field values refused by their field and dropped`]
      : []),
    ...(stats.refusedFields.length > 0
      ? [
          `fields not created because the name is used by a field of another kind: ${stats.refusedFields.join(', ')}`,
        ]
      : []),
  ].join(', ')

/** Le rang et les champs internes du site : leurs identifiants et leurs noms (traduits selon la langue du site). */
const historyDrop = (classes: ReturnType<typeof classifyFields>): HistoryDrop => {
  const dropped = [...classes.values()].filter(
    (field) => 'skip' in field && (field.skip === 'internal' || field.skip === 'rank'),
  )

  return {
    ids: new Set(dropped.map((field) => field.jiraId)),
    names: new Set(dropped.map((field) => field.name.toLowerCase())),
  }
}

@Injectable()
export class JiraImporter {
  constructor(
    private readonly state: JiraStateRepo,
    private readonly writer: JiraWriteRepo,
    private readonly storage: AttachmentStorage,
    @Inject(APP_CONFIG) private readonly config: Pick<Env, 'ATTACHMENT_MAX_BYTES'>,
  ) {}

  /** Exécute l'import ; rend le code de sortie : 0 quand tout s'est passé, 1 quand un projet bloque ou échoue. */
  async run(client: JiraClient, options: ImportOptions, print: Print): Promise<number> {
    await client.checkCredentials()
    const projects = await client.projects(options.projects)
    const classes = classifyFields(await client.fieldDefinitions())
    const people = new People(await this.resolveMapping(options.mappingPath))
    const source = `jira:${new URL(options.site).host}`
    const selected = new Set([
      ...projects.map((project) => project.key),
      ...(await this.state.importedProjectKeys(source)),
    ])
    const outcomes: ProjectOutcome[] = []
    for (const project of projects) {
      outcomes.push(
        await this.importProject(
          { client, project, options, people, classes, source, selected },
          print,
        ),
      )
    }
    renderReport(outcomes, people, options.apply).forEach(print)
    if (options.mappingTemplatePath !== null) {
      const template = Object.fromEntries(
        people.entries().map((person) => [person.accountId, null]),
      )
      await writeFile(options.mappingTemplatePath, `${JSON.stringify(template, null, 2)}\n`, {
        mode: 0o600,
      })
      print('A mapping template was written, in the order of the people list above.')
    }

    return outcomes.some((outcome) => outcome.status === 'blocked' || outcome.status === 'failed')
      ? 1
      : 0
  }

  /** Le fichier de correspondance : compte Jira vers identifiant d'utilisateur Jalon ; une adresse sans compte est refusée. */
  private async resolveMapping(path: string | null): Promise<Map<string, string | null>> {
    if (path === null) {
      return new Map()
    }
    const file = await readMappingFile(path)
    const emails = [...new Set([...file.values()].flatMap((address) => address ?? []))]
    const users = await this.state.userIdsByEmail(emails)
    const missing = [...file.entries()]
      .filter(([, address]) => address !== null && !users.has(address))
      .map(([accountId]) => accountId)
    if (missing.length > 0) {
      throw new ImportRefusal(
        `The mapping file points these Jira accounts to an address with no Jalon user: ${missing.slice(0, 20).join(', ')}.`,
      )
    }

    return new Map(
      [...file.entries()].map(([accountId, address]) => [
        accountId,
        address === null ? null : (users.get(address) ?? null),
      ]),
    )
  }

  private async importProject(
    run: {
      client: JiraClient
      project: JiraProject
      options: ImportOptions
      people: People
      classes: ReturnType<typeof classifyFields>
      source: string
      selected: ReadonlySet<string>
    },
    print: Print,
  ): Promise<ProjectOutcome> {
    const { client, project, options, people, source } = run
    const findings = new Findings()
    const unsupported: Tally = {}
    const saved: string[] = []
    const outcome: ProjectOutcome = {
      plan: null,
      key: project.key,
      status: 'ready',
      failure: null,
      unsupported,
      findings,
      written: null,
    }
    try {
      const existing = await this.state.findProject(source, project.key, project.id)
      const env: MapEnv = {
        projectKey: project.key,
        context: {
          mapUser: (accountId) => {
            const userId = people.userId(accountId)

            return userId === null ? null : { userId }
          },
          projectKeys: run.selected,
          siteOrigin: options.site,
        },
        people,
        fields: run.classes,
        historyDrop: historyDrop(run.classes),
        findings,
        unsupported,
      }
      const issues = await fetchIssues(client, project, env, (read) =>
        print(`${project.key}: ${read} tickets read`),
      )
      const plan = planProject({
        project,
        issues,
        existing,
        targets:
          existing === null
            ? this.state.defaultTargets()
            : { types: existing.types, statuses: existing.statuses },
        classes: run.classes,
        leadId:
          project.lead === null || project.lead === undefined ? null : people.see(project.lead),
        attachmentMaxBytes: this.config.ATTACHMENT_MAX_BYTES,
        selectedKeys: run.selected,
        findings,
      })
      outcome.plan = plan
      if (plan.blockers.length > 0) {
        outcome.status = 'blocked'
      } else if (options.apply) {
        await downloadAttachments(
          client,
          this.storage,
          plan.issues.map((entry) => entry.issue),
          this.config.ATTACHMENT_MAX_BYTES,
          findings,
          saved,
        )
        outcome.written = summary(await this.writer.write(source, plan))
        outcome.status = 'imported'
      }
    } catch (error) {
      await Promise.all(saved.map((key) => this.storage.remove(key)))
      outcome.status = 'failed'
      outcome.failure = describeFailure(error)
    }

    return outcome
  }
}
