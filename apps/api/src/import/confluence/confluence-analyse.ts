/*
 * L'analyse à blanc des corps : chaque page à créer ou à mettre à jour est lue et convertie pour compter les macros
 * sans équivalent, les liens perdus et les pages signalées, sans rien écrire. Les identifiants de pages et d'images
 * sont des remplaçants : seuls les comptes importent.
 */

// -- Imports internes --
import { convertBody } from './confluence-convert.js'
import type { ConvertEnv } from './confluence-convert.js'
import { PLACEHOLDER_ID } from './confluence-index.js'
import type { PlanRun } from './confluence-plan.js'
import type { SpacePlan } from './confluence-types.js'
import { displayFileName } from '../../attachments/file-name.js'
import { JiraRequestError } from '../jira/jira-errors.js'

const RASTER = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])

export const analyseSpace = async (
  run: PlanRun,
  env: ConvertEnv,
  plan: SpacePlan,
  print: (line: string) => void,
): Promise<void> => {
  let done = 0
  for (const page of plan.pages) {
    if (page.kind === 'folder' || (page.action !== 'create' && page.action !== 'update')) {
      continue
    }
    const images = new Set(
      page.attachments
        .filter((file) => RASTER.has(file.mediaType))
        .map((file) => displayFileName(file.fileName)),
    )
    try {
      const fetched = await run.client.page(page.id)
      await convertBody(
        env,
        plan.space.key,
        fetched.body?.storage?.value ?? '',
        page.labels,
        (name) => (images.has(displayFileName(name)) ? PLACEHOLDER_ID : null),
        { tally: plan.unsupported, notes: plan.findings },
      )
    } catch (error) {
      if (!(error instanceof JiraRequestError && error.status === 404)) {
        throw error
      }
      plan.findings.add('pages that disappeared from Confluence during the import')
    }
    done += 1
    if (done % 50 === 0) {
      print(`${plan.space.key}: ${done} pages analysed`)
    }
  }
}
