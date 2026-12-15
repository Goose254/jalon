/*
 * Adresses du courriel entrant, toutes sur la boîte de base par l'adressage « plus » : `base+<jeton>@domaine` pour un
 * nouveau ticket dans un projet, `base+r.<jeton>@domaine` pour une réponse à une notification. L'adresse de base seule
 * ne mène nulle part.
 */

/** Ce que vise un message : le jeton d'un projet, ou celui d'une réponse. */
export type MailTarget = { kind: 'project'; token: string } | { kind: 'reply'; token: string }

const REPLY_PREFIX = 'r.'

const splitAddress = (address: string): { local: string; domain: string } | null => {
  const at = address.lastIndexOf('@')
  if (at <= 0 || at === address.length - 1) {
    return null
  }

  return {
    local: address.slice(0, at).trim().toLowerCase(),
    domain: address
      .slice(at + 1)
      .trim()
      .toLowerCase(),
  }
}

/** L'adresse d'un projet. */
export const projectAddress = (base: string, token: string): string => tagged(base, token)

/** L'adresse de réponse d'un courriel de notification. */
export const replyAddress = (base: string, token: string): string =>
  tagged(base, `${REPLY_PREFIX}${token}`)

const tagged = (base: string, tag: string): string => {
  const at = base.lastIndexOf('@')

  return `${base.slice(0, at)}+${tag}${base.slice(at)}`
}

/**
 * La cible d'un message d'après ses destinataires (`To`, `Cc`, et les en-têtes de remise que pose le serveur) : une
 * seule cible reconnue, `none` quand aucune adresse n'en porte, `ambiguous` quand le message en vise plusieurs.
 */
export const targetOf = (
  base: string,
  recipients: readonly string[],
): MailTarget | 'none' | 'ambiguous' => {
  const home = splitAddress(base)
  if (home === null) {
    return 'none'
  }
  const found = new Map<string, MailTarget>()
  for (const recipient of recipients) {
    const parts = splitAddress(recipient)
    if (
      parts === null ||
      parts.domain !== home.domain ||
      !parts.local.startsWith(`${home.local}+`)
    ) {
      continue
    }
    const tag = parts.local.slice(home.local.length + 1)
    if (tag === '') {
      continue
    }
    const target: MailTarget = tag.startsWith(REPLY_PREFIX)
      ? { kind: 'reply', token: tag.slice(REPLY_PREFIX.length) }
      : { kind: 'project', token: tag }
    found.set(`${target.kind}:${target.token}`, target)
  }
  const targets = [...found.values()]
  if (targets.length > 1) {
    return 'ambiguous'
  }

  return targets[0] ?? 'none'
}

/** Domaine d'une adresse, en minuscules ; `null` pour une adresse sans domaine. */
export const domainOf = (address: string): string | null => splitAddress(address)?.domain ?? null
