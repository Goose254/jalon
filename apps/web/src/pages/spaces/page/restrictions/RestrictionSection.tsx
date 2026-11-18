// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { usePageMutations } from '@/hooks/spaces/usePageMutations'
import classes from '@/pages/spaces/page/Page.module.css'
import { PrincipalPicker } from '@/pages/spaces/page/restrictions/PrincipalPicker'
import type { RestrictionSectionProps } from '@/pages/spaces/page/restrictions/restrictions.types'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import type { PageAncestor, PrincipalRef, RestrictionPrincipal } from '@/types/spaces/spaces.types'

const refOf = (principal: RestrictionPrincipal): PrincipalRef => ({
  type: principal.type,
  id: principal.id,
})

/**
 * Une nature de restriction (voir ou modifier) : les pages dont elle est héritée, la liste propre avec ses
 * retraits, l'ajout parmi les membres de l'espace, la levée, et en une phrase ce que la liste implique.
 */
export const RestrictionSection = ({
  pageId,
  kind,
  side,
  members,
  pagePath,
}: RestrictionSectionProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const { setRestriction, lift } = usePageMutations(pageId)
  const own: RestrictionPrincipal[] | null = side.own
  const failure: unknown = setRestriction.error ?? lift.error
  const taken: Set<string> = new Set(
    (own ?? []).map(
      (principal: RestrictionPrincipal): string => `${principal.type}:${principal.id}`,
    ),
  )

  const save = (principals: PrincipalRef[]): void => {
    lift.reset()
    setRestriction.mutate({ kind, principals })
  }

  return (
    <Box
      component="section"
      className={classes['restriction']}
    >
      <SectionTitle level={3}>{t(`restrictions.${kind}.title`)}</SectionTitle>
      {side.inheritedFrom.length > 0 && (
        <InlineAlert tone="info">
          <span>
            {t(`restrictions.${kind}.inherited`)}{' '}
            {side.inheritedFrom.map((ancestor: PageAncestor, index: number): ReactElement => (
              <span key={ancestor.id}>
                {index > 0 && ', '}
                <Link to={pagePath(ancestor.id)}>{ancestor.title}</Link>
              </span>
            ))}
          </span>
        </InlineAlert>
      )}
      {own === null ? (
        <p className={classes['note']}>{t(`restrictions.${kind}.none`)}</p>
      ) : (
        <>
          <ul className={classes['principalList']}>
            {own.map((principal: RestrictionPrincipal): ReactElement => (
              <li
                key={`${principal.type}:${principal.id}`}
                className={classes['principal']}
                data-inactive={principal.active ? undefined : ''}
              >
                <span className={classes['principalName']}>{principal.name}</span>
                <StatusBadge tone="outline">
                  {principal.type === 'group' ? t('restrictions.group') : t('restrictions.user')}
                </StatusBadge>
                {!principal.active && (
                  <StatusBadge tone="neutral">{t('restrictions.inactive')}</StatusBadge>
                )}
                <Box className={classes['grow']} />
                <DefaultButton
                  size="sm"
                  aria-label={t('restrictions.remove', { name: principal.name })}
                  onClick={(): void =>
                    save(
                      own
                        .filter((other: RestrictionPrincipal): boolean => other !== principal)
                        .map(refOf),
                    )
                  }
                >
                  {t('restrictions.removeAction')}
                </DefaultButton>
              </li>
            ))}
          </ul>
          <p className={classes['note']}>{t(`restrictions.${kind}.consequence`)}</p>
        </>
      )}
      <PrincipalPicker
        members={members}
        taken={taken}
        pending={setRestriction.isPending}
        onAdd={(type: 'user' | 'group', id: string): void =>
          save([...(own ?? []).map(refOf), { type, id }])
        }
      />
      {own !== null && (
        <Box>
          <DefaultButton
            size="sm"
            loading={lift.isPending}
            onClick={(): void => {
              setRestriction.reset()
              lift.mutate(kind)
            }}
          >
            {t(`restrictions.${kind}.lift`)}
          </DefaultButton>
        </Box>
      )}
      {failure !== null && failure !== undefined && <SpaceError error={failure} />}
    </Box>
  )
}
