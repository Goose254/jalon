// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import classes from '@/pages/admin/users/Users.module.css'
import type { UserAccountSectionProps } from '@/pages/admin/users/users.types'
import { capitalizeFirst, formatDateTime, formatLongDate, formatRelative } from '@/utils/date.utils'

/** Faits du compte : méthodes et facteurs, rôle, dates, codes de récupération et invitation ouverte. */
export const UserAccountSection = ({ user, factors }: UserAccountSectionProps): ReactElement => {
  const { t } = useTranslation('admin')

  const methods: string[] = [
    ...(user.signInProviders.includes('gitlab') ? [t('detail.factors.gitlab')] : []),
    ...(factors.passwordSet ? [t('detail.factors.password')] : []),
    ...(factors.totpEnrolled ? [t('detail.factors.totp')] : []),
    ...(factors.passkeyCount > 0
      ? [t('detail.factors.passkey', { count: factors.passkeyCount })]
      : []),
  ]
  const invitation = user.openLink?.purpose === 'invite' ? user.openLink : null

  return (
    <section className={classes['section']}>
      <SectionTitle level={3}>{t('detail.account.title')}</SectionTitle>
      <dl className={classes['facts']}>
        <dt>{t('detail.account.signIn')}</dt>
        <dd>{methods.length > 0 ? methods.join(', ') : t('detail.account.none')}</dd>
        <dt>{t('detail.account.role')}</dt>
        <dd>
          {user.isInstanceAdmin ? t('detail.account.roleAdmin') : t('detail.account.roleMember')}
        </dd>
        <dt>{t('detail.account.created')}</dt>
        <dd>{formatLongDate(user.createdAt)}</dd>
        <dt>{t('detail.account.lastSignIn')}</dt>
        <dd>
          {user.lastSignInAt === null
            ? t('users.table.neverSignedIn')
            : capitalizeFirst(formatRelative(user.lastSignInAt))}
        </dd>
        {factors.passwordSet && (
          <>
            <dt>{t('detail.account.recovery')}</dt>
            <dd>{t('detail.account.recoveryLeft', { count: factors.recoveryCodesLeft })}</dd>
          </>
        )}
        {invitation && (
          <>
            <dt>{t('detail.account.invitation')}</dt>
            <dd>
              {t('detail.account.invitationExpires', {
                date: formatDateTime(invitation.expiresAt),
              })}
            </dd>
          </>
        )}
      </dl>
    </section>
  )
}
