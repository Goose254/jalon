// -- Imports internes --
import { ImportRefusal } from './jira-errors.js'
import type { JiraStateRepo } from './jira-state.repo.js'

/**
 * Relie les adresses d'un fichier de correspondance aux utilisateurs Jalon : compte Atlassian vers identifiant
 * d'utilisateur, ou `null`. Une adresse sans compte est refusée ; `service` nomme la source dans le message.
 */
export const resolvePeopleMapping = async (
  state: Pick<JiraStateRepo, 'userIdsByEmail'>,
  file: ReadonlyMap<string, string | null>,
  service: string,
): Promise<Map<string, string | null>> => {
  const emails = [...new Set([...file.values()].flatMap((address) => address ?? []))]
  const users = await state.userIdsByEmail(emails)
  const missing = [...file.entries()]
    .filter(([, address]) => address !== null && !users.has(address))
    .map(([accountId]) => accountId)
  if (missing.length > 0) {
    throw new ImportRefusal(
      `The mapping file points these ${service} accounts to an address with no Jalon user: ${missing.slice(0, 20).join(', ')}.`,
    )
  }

  return new Map(
    [...file.entries()].map(([accountId, address]) => [
      accountId,
      address === null ? null : (users.get(address) ?? null),
    ]),
  )
}
