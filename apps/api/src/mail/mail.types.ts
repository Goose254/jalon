/** Courriel en texte brut, sans l'expéditeur : celui-ci vient de la configuration. */
export type MailContent = {
  to: string
  subject: string
  text: string
}

/** Envoi effectif d'un courriel ; remplaçable dans les tests. */
export type MailTransport = {
  send(message: MailContent & { from: string }): Promise<void>
}

/** Jeton d'injection du transport ; sa valeur est `null` quand `SMTP_URL` n'est pas renseignée. */
export const MAIL_TRANSPORT = Symbol('MAIL_TRANSPORT')
