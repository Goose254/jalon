// -- Imports bibliothèques --
import type { MailTestResult } from '@jalon/shared'

/** Courriel en texte brut, sans l'expéditeur : celui-ci vient de la configuration. */
export type MailContent = {
  to: string
  subject: string
  text: string
}

/** Envoi effectif d'un courriel ; remplaçable dans les tests. */
export type MailTransport = {
  send(message: MailContent & { from: string }): Promise<void>
  /** Absent : le transport est toujours prêt (un transport de test). Faux : aucun serveur de courrier n'est réglé. */
  configured?(): Promise<boolean>
  /** Classe d'un échec d'envoi ; absent : `failed`. */
  classify?(error: unknown): MailTestResult
}

/** Jeton d'injection du transport ; celui de l'application lit les réglages à chaque envoi. */
export const MAIL_TRANSPORT = Symbol('MAIL_TRANSPORT')

/** Ce que les courriels reprennent des réglages : le nom de l'instance et le format des dates. */
export type MailContext = {
  instanceName: string
  formatDate: (date: Date) => string
}
