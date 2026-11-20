/** Clés du stockage de session : le jeton de l'installation, le jeton de l'invitation de l'administrateur, l'étape. */
const TOKEN_KEY: string = 'jalon.setup.token'
const INVITATION_KEY: string = 'jalon.setup.invitation'
const STEP_KEY: string = 'jalon.setup.step'

/** Forme d'un jeton : 43 caractères base64url. */
const TOKEN_PATTERN: RegExp = /^[A-Za-z0-9_-]{43}$/

const read = (key: string): string | null => {
  try {
    return window.sessionStorage.getItem(key)
  } catch {
    return null
  }
}

const write = (key: string, value: string | null): void => {
  try {
    if (value === null) {
      window.sessionStorage.removeItem(key)
    } else {
      window.sessionStorage.setItem(key, value)
    }
  } catch {
    // Stockage refusé : l'installation continue, sans reprise après un rechargement.
  }
}

/**
 * Jeton de l'installation : celui du fragment de l'adresse (il est alors gardé en session et le fragment effacé, pour
 * qu'il ne reste ni dans l'historique ni dans un lien copié), sinon celui de la session ; `null` sans jeton.
 */
export const takeSetupToken = (): string | null => {
  const fragment: string = window.location.hash.replace(/^#/, '')
  if (TOKEN_PATTERN.test(fragment)) {
    write(TOKEN_KEY, fragment)
    window.history.replaceState(null, '', window.location.pathname + window.location.search)

    return fragment
  }
  const stored: string | null = read(TOKEN_KEY)

  return stored !== null && TOKEN_PATTERN.test(stored) ? stored : null
}

/** Jeton de l'invitation de l'administrateur de l'installation, ou `null`. */
export const readInvitationToken = (): string | null => read(INVITATION_KEY)

export const saveInvitationToken = (token: string): void => write(INVITATION_KEY, token)

/** Dernière étape atteinte, pour reprendre après un rechargement ; `null` sans valeur lisible. */
export const readStep = (): string | null => read(STEP_KEY)

export const saveStep = (step: string): void => write(STEP_KEY, step)

/** Efface tout ce que l'installation a gardé en session : jeton, invitation et étape. */
export const clearSetupStorage = (): void => {
  write(TOKEN_KEY, null)
  write(INVITATION_KEY, null)
  write(STEP_KEY, null)
}
