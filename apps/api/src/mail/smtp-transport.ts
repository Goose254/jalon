// -- Imports bibliothèques --
import { createTransport } from 'nodemailer'
import type { Transporter } from 'nodemailer'

// -- Imports internes --
import type { MailContent, MailTransport } from './mail.types.js'

/** Transport SMTP porté par nodemailer. */
export class SmtpTransport implements MailTransport {
  private readonly transporter: Transporter

  constructor(url: string) {
    this.transporter = createTransport(url)
  }

  async send(message: MailContent & { from: string }): Promise<void> {
    await this.transporter.sendMail(message)
  }
}
