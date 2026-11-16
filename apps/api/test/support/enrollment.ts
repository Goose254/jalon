import { cookiePair, csrfPost, PASSWORD, tokenOfLink, totpCode } from './accounts.js'
import type { AccountsContext } from './accounts.js'

export const ENROLLMENT_EMAIL = 'enrollment@example.test'

export type PendingInvitation = { id: string; token: string; userId: string }

/** Crée une invitation pour l'adresse de test. */
export const invite = async (
  context: AccountsContext,
  grantsAdmin = false,
): Promise<PendingInvitation> => {
  const issued = await context.invitations.create({ email: ENROLLMENT_EMAIL, grantsAdmin })

  return { id: issued.id, token: tokenOfLink(issued.link), userId: issued.userId }
}

/** Invitation puis mot de passe : renvoie aussi le cookie de l'étape d'enrôlement. */
export const withPassword = async (
  context: AccountsContext,
  grantsAdmin = false,
): Promise<PendingInvitation & { cookie: string }> => {
  const invitation = await invite(context, grantsAdmin)
  const response = await csrfPost(
    context.server(),
    `/api/auth/invitations/${invitation.token}/password`,
  ).send({
    password: PASSWORD,
  })

  return { ...invitation, cookie: cookiePair(response, 'jalon_pending')! }
}

/** Démarre l'authentificateur et le confirme : renvoie le secret et les codes de secours. */
export const startAndConfirm = async (
  context: AccountsContext,
  cookie: string,
): Promise<{ secret: string; codes: string[] }> => {
  const start = await csrfPost(context.server(), '/api/auth/enrollment/totp/start', cookie)
  const confirm = await csrfPost(
    context.server(),
    '/api/auth/enrollment/totp/confirm',
    cookie,
  ).send({
    code: totpCode(start.body.secret),
  })

  return { secret: start.body.secret, codes: confirm.body.recoveryCodes }
}
