/** Ce que GitLab reproche à l'adresse d'un webhook : un ensemble fermé, jamais son texte. */
export type HookRejection = 'local_address' | 'unresolved_host' | 'invalid_url' | 'other'

/**
 * Classe le corps d'un refus de GitLab (400 ou 422 à la création d'un webhook) d'après les formules de son contrôle
 * d'adresse. Le texte lu n'est conservé nulle part : seule la classe en sort.
 */
export const classifyHookRejection = (body: string): HookRejection => {
  if (/localhost|local network|loopback|link[- ]local/i.test(body)) {
    return 'local_address'
  }
  if (/cannot be resolved/i.test(body)) {
    return 'unresolved_host'
  }
  if (/uri is invalid|valid url|invalid url|only allowed schemes/i.test(body)) {
    return 'invalid_url'
  }

  return 'other'
}
