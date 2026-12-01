/*
 * Le Markdown que les agents écrivent et lisent, face au document riche que Jalon stocke. L'entrée est analysée sans
 * rien rendre, puis jugée par les validateurs ordinaires ; les clés de tickets ne deviennent des références que si
 * l'appelant les lit (une clé cachée reste du texte, comme dans l'API).
 */

// -- Imports bibliothèques --
import { parsePageDocument, toMarkdown } from '@jalon/editor'
import type { Document, DocumentFailure, PageDocument } from '@jalon/editor'
import {
  candidateIssueKeys,
  markdownToDocument,
  markdownToPageDocument,
} from '@jalon/editor/from-markdown'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { InputProblem } from './mcp-errors.js'
import { IssueKeyService } from '../issues/issue-key.service.js'
import type { Principal } from '../security/principal.js'

const FAILURES: Record<DocumentFailure, string> = {
  not_a_document: 'the text could not be converted',
  unknown_node: 'the text uses a block this document does not support',
  unknown_mark: 'the text uses formatting this document does not support',
  unknown_attribute: 'the text uses an attribute this document does not support',
  bad_link: 'a link is not an http, https or mailto address',
  too_deep: 'the text is nested too deeply',
  too_many_nodes: 'the text is too long',
  too_large: 'the text is too large',
  invalid: 'the text is not a valid document',
}

@Injectable()
export class MarkdownBridge {
  constructor(private readonly keys: IssueKeyService) {}

  /** Description ou commentaire de ticket : tableaux et encadrés restent du texte. */
  async ticketDocument(principal: Principal, field: string, markdown: string): Promise<Document> {
    const result = markdownToDocument(markdown, {
      issueKeys: await this.readable(principal, markdown),
    })
    if (!result.ok) {
      throw new InputProblem([`${field}: ${FAILURES[result.reason]}`])
    }

    return result.document
  }

  /** Contenu de page : tableaux et encadrés compris. */
  async pageDocument(principal: Principal, field: string, markdown: string): Promise<PageDocument> {
    const result = markdownToPageDocument(markdown, {
      issueKeys: await this.readable(principal, markdown),
    })
    if (!result.ok) {
      throw new InputProblem([`${field}: ${FAILURES[result.reason]}`])
    }

    return result.document
  }

  /** Le Markdown d'un document stocké ; vide quand le document n'est pas valide. */
  markdownOf(document: unknown): string {
    const parsed = parsePageDocument(document)

    return parsed.ok
      ? toMarkdown(parsed.document, { attachmentHref: (id) => `attachment:${id}` }).trimEnd()
      : ''
  }

  /** Les clés du texte qu'un ticket lisible par l'appelant porte. */
  private async readable(principal: Principal, markdown: string): Promise<Set<string>> {
    const found = new Set<string>()
    for (const key of candidateIssueKeys(markdown)) {
      try {
        await this.keys.resolve(principal, key)
        found.add(key)
      } catch {
        // Une clé inconnue ou cachée reste du texte.
      }
    }

    return found
  }
}
