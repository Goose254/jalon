/** Les appels d'identité traitent eux-mêmes leur 401 (identifiants refusés, état expiré) : aucune redirection globale. */
export const OWN_401: { redirectOnAuthError: false } = { redirectOnAuthError: false }
