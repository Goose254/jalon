/*
 * La conversion d'un corps de page, de bout en bout : analyse du format de stockage, noms des personnes citées, blocs,
 * règlement des références de ticket contre ceux que Jalon connaît, étiquettes, puis mise au gabarit du validateur.
 * Le rapport à blanc et l'écriture passent par ici : ils comptent la même chose.
 */

// -- Imports bibliothèques --
import { parseIssueKey } from '@jalon/shared'

// -- Imports internes --
import type { PageIndex } from './confluence-index.js'
import type { PeopleDirectory } from './confluence-people.js'
import type { ConfluenceStateRepo } from './confluence-state.repo.js'
import {
  accountsOf,
  fitDocument,
  labelsBlock,
  parseStorage,
  settleIssueRefs,
  toBlocks,
} from './storage/storage-to-document.js'
import type { FittedDocument } from './storage/storage-to-document.js'
import type { Tally } from './storage/storage-types.js'
import type { Findings } from '../jira/findings.js'

/** Ce que la conversion d'un corps lit de l'import. */
export type ConvertEnv = {
  siteOrigin: string
  directory: PeopleDirectory
  state: Pick<ConfluenceStateRepo, 'existingIssueKeys'>
  index: PageIndex
  /** Vrai pour le rapport à blanc : les pages et les images se résolvent en identifiants de remplacement. */
  placeholder: boolean
}

/** Ce que la conversion d'un corps compte et dépose : macros inconnues et constats. */
export type ConvertSinks = { tally: Tally; notes: Findings }

export const convertBody = async (
  env: ConvertEnv,
  spaceKey: string,
  xml: string,
  labels: readonly string[],
  imageNamed: (fileName: string) => string | null,
  sinks: ConvertSinks,
): Promise<FittedDocument> => {
  const tree = parseStorage(xml)
  await env.directory.learn(accountsOf(tree))
  const body = toBlocks(tree, {
    siteOrigin: env.siteOrigin,
    spaceKey,
    userOf: (accountId) => env.directory.userOf(accountId),
    nameOf: (accountId) => env.directory.nameOf(accountId),
    ...env.index.resolver(env.placeholder),
    imageNamed,
    tally: sinks.tally,
    notes: sinks.notes,
  })
  const parsed = body.issueKeys.flatMap((key) => parseIssueKey(key) ?? [])
  const known = await env.state.existingIssueKeys(parsed)
  const lost = settleIssueRefs(body.blocks, known)
  if (lost > 0) {
    sinks.notes.add('Jira issue references to tickets not found in Jalon, kept as text', lost)
  }
  const fitted = fitDocument([...body.blocks, ...labelsBlock(labels)])
  if (fitted.flag === 'plain-text') {
    sinks.notes.add('pages kept as plain text only, flagged')
  } else if (fitted.flag === 'truncated') {
    sinks.notes.add('pages cut to fit the size limit, flagged')
  }

  return fitted
}
