// -- Imports bibliothèques --
import type { INestApplicationContext } from '@nestjs/common'

// -- Imports internes --
import type { ConfluenceInvocation } from './import-confluence-args.js'
import { ConfluenceClient } from '../import/confluence/confluence-client.js'
import { ConfluenceImporter } from '../import/confluence/confluence-importer.js'
import { safeMessage } from '../import/jira/jira-errors.js'
import { JiraRequester } from '../import/jira/jira-request.js'

/**
 * Importe depuis un site Confluence Cloud : un rapport à blanc par défaut, l'écriture avec `--apply`. Renvoie le code
 * de sortie du processus ; une erreur de Confluence ou du fichier de correspondance s'affiche sans contenu de page.
 */
export const importConfluence = async (
  app: INestApplicationContext,
  invocation: ConfluenceInvocation,
  print: (line: string) => void,
): Promise<number> => {
  const requester = new JiraRequester({
    site: invocation.options.site,
    email: invocation.email,
    token: invocation.token,
    requestsPerSecond: invocation.requestsPerSecond,
    service: 'Confluence',
  })
  try {
    return await app
      .get(ConfluenceImporter)
      .run(new ConfluenceClient(requester), invocation.options, print)
  } catch (error) {
    print(`Refused: ${safeMessage(error)}`)

    return 1
  }
}
