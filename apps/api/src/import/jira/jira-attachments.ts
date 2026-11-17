// -- Imports internes --
import type { Findings } from './findings.js'
import type { JiraClient } from './jira-client.js'
import { JiraRequestError } from './jira-errors.js'
import type { ImportIssue } from './jira-types.js'
import { UploadTooLargeError } from '../../attachments/attachment-storage.js'
import type { AttachmentStorage } from '../../attachments/attachment-storage.js'
import { sniffType } from '../../attachments/sniff.js'

/**
 * Télécharge les pièces jointes du plan et les range par le stockage (taille maximale, type reconnu d'après le
 * contenu). Une pièce jointe devenue trop grosse ou disparue de Jira est retirée du plan et comptée. `saved` reçoit les
 * clés rangées au fur et à mesure : l'appelant efface ces fichiers si le projet échoue.
 */
export const downloadAttachments = async (
  client: JiraClient,
  storage: AttachmentStorage,
  issues: readonly ImportIssue[],
  maxBytes: number,
  findings: Findings,
  saved: string[],
): Promise<void> => {
  for (const issue of issues) {
    const kept: ImportIssue['attachments'] = []
    for (const file of issue.attachments) {
      try {
        const stored = await storage.save(await client.attachment(file.contentUrl), maxBytes)
        saved.push(stored.key)
        kept.push({ ...file, stored: { ...stored, contentType: sniffType(stored.head) } })
      } catch (error) {
        if (error instanceof UploadTooLargeError) {
          findings.add('attachments over the size limit, skipped')
        } else if (error instanceof JiraRequestError && [403, 404, 410].includes(error.status)) {
          findings.add('attachments that Jira no longer serves, skipped')
        } else {
          throw error
        }
      }
    }
    issue.attachments = kept
  }
}
