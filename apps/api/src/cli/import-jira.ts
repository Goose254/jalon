// -- Imports bibliothèques --
import type { INestApplicationContext } from '@nestjs/common'

// -- Imports internes --
import type { ImportInvocation } from './import-jira-args.js'
import { JiraClient } from '../import/jira/jira-client.js'
import { safeMessage } from '../import/jira/jira-errors.js'
import { JiraImporter } from '../import/jira/jira-importer.js'
import { JiraRequester } from '../import/jira/jira-request.js'

/**
 * Importe depuis un site Jira Cloud : un rapport à blanc par défaut, l'écriture avec `--apply`. Renvoie le code de
 * sortie du processus ; une erreur de Jira ou du fichier de correspondance s'affiche sans contenu de ticket.
 */
export const importJira = async (
  app: INestApplicationContext,
  invocation: ImportInvocation,
  print: (line: string) => void,
): Promise<number> => {
  const requester = new JiraRequester({
    site: invocation.options.site,
    email: invocation.email,
    token: invocation.token,
    requestsPerSecond: invocation.requestsPerSecond,
  })
  try {
    return await app.get(JiraImporter).run(new JiraClient(requester), invocation.options, print)
  } catch (error) {
    print(`Refused: ${safeMessage(error)}`)

    return 1
  }
}
