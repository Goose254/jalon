// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PageIcon } from '@/components/ui/atoms/icons/PageIcon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useMentionedInQuery, useReferencesQuery } from '@/hooks/spaces/usePageQueries'
import classes from '@/pages/spaces/page/Page.module.css'
import type { PageSectionProps } from '@/pages/spaces/page/page.types'
import { RelationsSection } from '@/pages/spaces/page/relations/RelationsSection'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import { spacePagePath, ticketShortPath } from '@/router/constants'
import type { ReferenceItem } from '@/types/spaces/spaces.types'

/** Une liste d'éléments cités ou citants : une page ouvre la page, un ticket ouvre le ticket par son lien court. */
const ReferenceList = ({
  items,
  empty,
  label,
}: {
  items: readonly ReferenceItem[]
  empty: string
  label: string
}): ReactElement =>
  items.length === 0 ? (
    <p className={classes['note']}>{empty}</p>
  ) : (
    <ul
      className={classes['plainList']}
      aria-label={label}
    >
      {items.map((item: ReferenceItem): ReactElement => (
        <li
          key={`${item.kind}:${item.id}`}
          className={classes['reference']}
        >
          {item.kind === 'page' ? (
            <Link to={spacePagePath(item.spaceKey, item.id)}>
              <PageIcon
                kind={item.pageKind}
                icon={item.icon}
                color={item.iconColor}
              />{' '}
              {item.title}
            </Link>
          ) : (
            <Link to={ticketShortPath(item.key)}>
              <span className={classes['keyCell']}>{item.key}</span> {item.title}
            </Link>
          )}
        </li>
      ))}
    </ul>
  )

/** « Mentionnée dans » (ce qui cite la page) et « Références » (ce que la page cite), seulement ce que la personne lit. */
export const ReferencesSection = (props: PageSectionProps): ReactElement => {
  const { page } = props
  const { t } = useTranslation('spaces')
  const mentioned = useMentionedInQuery(page.id)
  const references = useReferencesQuery(page.id)

  if (mentioned.isError || references.isError) {
    return (
      <SpaceFailure
        error={mentioned.error ?? references.error}
        onRetry={(): void => {
          void mentioned.refetch()
          void references.refetch()
        }}
      />
    )
  }

  return (
    <Box className={classes['stack']}>
      <RelationsSection {...props} />
      <section>
        <SectionTitle level={3}>{t('references.mentionedIn')}</SectionTitle>
        {mentioned.data === undefined ? (
          <LoadingState
            variant="section"
            label={t('references.loading')}
          />
        ) : (
          <ReferenceList
            items={mentioned.data}
            empty={t('references.mentionedInNone')}
            label={t('references.mentionedIn')}
          />
        )}
      </section>
      <section>
        <SectionTitle level={3}>{t('references.cites')}</SectionTitle>
        {references.data === undefined ? (
          <LoadingState
            variant="section"
            label={t('references.loading')}
          />
        ) : (
          <ReferenceList
            items={references.data}
            empty={t('references.citesNone')}
            label={t('references.cites')}
          />
        )}
      </section>
    </Box>
  )
}
