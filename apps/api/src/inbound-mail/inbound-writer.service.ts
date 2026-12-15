// -- Imports bibliothèques --
import { documentSchema } from '@jalon/editor'
import type { Document } from '@jalon/editor'
import { ISSUE_TITLE_MAX } from '@jalon/shared'
import { ConflictException, HttpException, Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import type { Admission } from './inbound-gate.service.js'
import { ticketCreatedMail } from './inbound-mail.templates.js'
import { bodyText, textDocument, ticketTitle } from './message-content.js'
import type { InboundMessage } from './parsed-message.js'
import { ProjectMailRepo } from './project-mail.repo.js'
import { stripReply } from './reply-strip.js'
import { AttachmentService } from '../attachments/attachment.service.js'
import { displayFileName } from '../attachments/file-name.js'
import { AuthzService } from '../authz/authz.service.js'
import { CommentService } from '../comments/comment.service.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { messagesFor } from '../i18n/messages.js'
import { IssueService } from '../issues/issue.service.js'
import type { JsonObject } from '../issues/issue.types.js'
import { MailService } from '../mail/mail.service.js'

/** Pièces jointes prises au plus dans un message. */
export const ATTACHMENTS_PER_MESSAGE = 10

/** Ce que l'écriture a produit, ou le motif qui l'en a empêchée. */
export type WriteOutcome =
  | { ok: true; issue: { key: string; number: number }; projectId: string }
  | {
      ok: false
      reason: 'empty_body' | 'too_large' | 'issue_archived' | 'no_permission' | 'project_disabled'
      projectId: string
    }

const MAIL = { kind: 'mail' } as const

/**
 * Écrit ce qu'un message admis apporte, par les mêmes services que l'interface et au nom de la personne : un ticket
 * (avec le modèle par défaut du type si le projet le veut) ou un commentaire. L'historique, l'outbox, les webhooks et
 * l'automatisation suivent comme pour une création dans l'application.
 */
@Injectable()
export class InboundWriter {
  constructor(
    private readonly projects: ProjectMailRepo,
    private readonly issues: IssueService,
    private readonly comments: CommentService,
    private readonly attachments: AttachmentService,
    private readonly authz: AuthzService,
    private readonly mail: MailService,
    @Inject(APP_CONFIG) private readonly config: Pick<Env, 'APP_ORIGIN'>,
  ) {}

  /**
   * `written` est appelé dès que le ticket ou le commentaire existe, avant les pièces jointes et la confirmation : ce qui
   * échoue ensuite ne doit jamais faire écrire le message une seconde fois.
   */
  async write(
    admission: Admission,
    message: InboundMessage,
    written: () => Promise<void>,
  ): Promise<WriteOutcome> {
    return admission.kind === 'ticket'
      ? this.ticket(admission, message, written)
      : this.reply(admission, message, written)
  }

  private async ticket(
    admission: Extract<Admission, { kind: 'ticket' }>,
    message: InboundMessage,
    written: () => Promise<void>,
  ): Promise<WriteOutcome> {
    const { account, inbox } = admission
    const projectId = inbox.projectId
    const text = bodyText(message.text, message.html)
    const body = text === null ? null : text === '' ? undefined : textDocument(text)
    if (text === null || body === null) {
      return { ok: false, reason: 'too_large', projectId }
    }
    const typeId = inbox.typeId ?? (await this.projects.defaultTypeId(projectId))
    if (typeId === null || (await this.projects.isSubtaskOrEpic(typeId))) {
      return { ok: false, reason: 'project_disabled', projectId }
    }
    const template = inbox.applyTemplate
      ? await this.projects.defaultTemplate(projectId, typeId)
      : null
    const subject = ticketTitle(message.subject, messagesFor(account.language).inbound.untitled)
    const title = [...`${template?.titlePrefix ?? ''}${subject}`]
      .slice(0, ISSUE_TITLE_MAX)
      .join('')
      .trim()
    const caller = { userId: account.id }
    let created
    try {
      created = await this.issues.create(
        caller,
        projectId,
        {
          typeId,
          title,
          description: describe(template?.description ?? null, body),
          ...(template?.priority == null ? {} : { priority: template.priority }),
          ...(template === null || template.labels.length === 0 ? {} : { labels: template.labels }),
        },
        MAIL,
      )
    } catch (error) {
      if (error instanceof HttpException) {
        return { ok: false, reason: 'project_disabled', projectId }
      }
      throw error
    }
    await written()
    const refused = await this.attach(caller, projectId, created.number, message)
    const context = await this.mail.contextFor(account.id)
    await this.mail.send(
      ticketCreatedMail(
        account.email,
        { key: created.key, title: created.title },
        `${this.config.APP_ORIGIN}/projets/${projectId}/tickets/${created.number}`,
        refused,
        context,
      ),
    )

    return { ok: true, issue: { key: created.key, number: created.number }, projectId }
  }

  private async reply(
    admission: Extract<Admission, { kind: 'reply' }>,
    message: InboundMessage,
    written: () => Promise<void>,
  ): Promise<WriteOutcome> {
    const { account, issue } = admission
    const projectId = issue.projectId
    const text = bodyText(message.text, message.html)
    if (text === null) {
      return { ok: false, reason: 'too_large', projectId }
    }
    const reply = stripReply(text)
    if (reply === '') {
      return { ok: false, reason: 'empty_body', projectId }
    }
    const body = textDocument(reply)
    if (body === null) {
      return { ok: false, reason: 'too_large', projectId }
    }
    const caller = { userId: account.id }
    try {
      await this.comments.create(caller, projectId, issue.number, body, { origin: MAIL })
    } catch (error) {
      if (error instanceof ConflictException) {
        return { ok: false, reason: 'issue_archived', projectId }
      }
      if (error instanceof HttpException) {
        return { ok: false, reason: 'no_permission', projectId }
      }
      throw error
    }
    await written()
    await this.attach(caller, projectId, issue.number, message)

    return { ok: true, issue: { key: issue.key, number: issue.number }, projectId }
  }

  /**
   * Ajoute les pièces jointes quand la personne détient `issue.attach`, chacune par le service des pièces jointes et ses
   * règles ; les images incorporées au HTML sont ignorées. Rend les noms de celles qui n'ont pas été ajoutées.
   */
  private async attach(
    caller: { userId: string },
    projectId: string,
    number: number,
    message: InboundMessage,
  ): Promise<string[]> {
    const files = message.attachments.filter((file) => !file.related)
    if (files.length === 0) {
      return []
    }
    const names = files.map((file) => displayFileName(file.fileName))
    if (!(await this.authz.can(caller, 'issue.attach', { projectId }))) {
      return names
    }
    const refused: string[] = []
    for (const [index, file] of files.entries()) {
      // Le ticket ou le commentaire existe déjà : un échec du stockage ne doit pas faire reprendre le message.
      const result =
        index < ATTACHMENTS_PER_MESSAGE
          ? await this.attachments
              .attachData(caller, projectId, number, file.fileName, file.content)
              .catch((): 'failed' => 'failed')
          : 'limit'
      if (typeof result === 'string') {
        refused.push(names[index] ?? '')
      }
    }

    return refused
  }
}

/** Description d'un ticket : le document du modèle puis le texte du message, ou l'un des deux seul. */
const describe = (template: JsonObject | null, body: Document | undefined): JsonObject | null => {
  const parts = [
    ...(template === null ? [] : ((template['content'] as unknown[] | undefined) ?? [])),
    ...(body?.content ?? []),
  ]
  if (parts.length === 0) {
    return null
  }
  const merged = documentSchema.safeParse({ type: 'doc', content: parts })
  if (merged.success) {
    return merged.data as unknown as JsonObject
  }

  return (body as unknown as JsonObject | undefined) ?? template
}
