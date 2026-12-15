/*
 * Un mot de passe enregistré ne part jamais vers un serveur ou un compte qu'on vient de choisir : changer l'hôte, le
 * port ou l'identifiant sans ressaisir le mot de passe est refusé.
 */

// -- Imports internes --
import type { SettingsService } from './settings.service.js'
import { SettingsRefusal } from './settings.types.js'

type ServerInput = {
  host: string
  port: number
  user: string | null
  password?: string | null | undefined
}

/** Refuse (`secret_required`) quand le mot de passe gardé servirait avec un autre hôte, port ou identifiant. */
export const refuseMovedSecret = async (
  settings: SettingsService,
  section: 'mail' | 'mailIn',
  input: ServerInput,
): Promise<void> => {
  if (input.password !== undefined || input.user === null) {
    return
  }
  const [state, host, port, user] =
    section === 'mail'
      ? await Promise.all([
          settings.secretState('mail.password'),
          settings.value('mail.host'),
          settings.value('mail.port'),
          settings.value('mail.user'),
        ])
      : await Promise.all([
          settings.secretState('mailIn.password'),
          settings.value('mailIn.host'),
          settings.value('mailIn.port'),
          settings.value('mailIn.user'),
        ])
  if (state.set && (input.host !== host || input.port !== port || input.user !== user)) {
    throw new SettingsRefusal('secret_required')
  }
}
