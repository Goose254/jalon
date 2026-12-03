// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { PageIcon } from '@/components/ui/atoms/icons/PageIcon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useAddRelation, useRemoveRelation } from '@/hooks/spaces/usePageMutations'
import { useRelationsQuery } from '@/hooks/spaces/usePageQueries'
import classes from '@/pages/spaces/page/Page.module.css'
import type { PageSectionProps } from '@/pages/spaces/page/page.types'
import { RelationPicker } from '@/pages/spaces/page/relations/RelationPicker'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import { spacePagePath, ticketShortPath } from '@/router/constants'
import type { PageRelation, RelationTarget } from '@/types/spaces/spaces.types'

/** Longueur maximale de la note d'un lien, la même que côté serveur. */
const NOTE_MAX: number = 200

/**
 * « Pages liées » : les liens explicites de la page vers des pages, des dossiers et des tickets que la personne lit,
 * avec leur note. Qui peut modifier la page en ajoute et en retire ; un lien vers ce qu'on ne lit pas est absent.
 */
export const RelationsSection = ({ page, access }: PageSectionProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const relations = useRelationsQuery(page.id, true)
  const add = useAddRelation(page.id)
  const remove = useRemoveRelation(page.id)
  const [note, setNote] = useState<string>('')
  const [pending, setPending] = useState<RelationTarget | null>(null)

  if (relations.isError) {
    return (
      <SpaceFailure
        error={relations.error}
        onRetry={(): void => void relations.refetch()}
      />
    )
  }

  const submit = (target: RelationTarget): void =>
    add.mutate(
      { target, note: note.trim() },
      {
        onSuccess: (): void => {
          setNote('')
          setPending(null)
        },
      },
    )

  return (
    <section className={classes['relations']}>
      <SectionTitle level={3}>{t('relations.title')}</SectionTitle>
      {relations.data === undefined ? (
        <LoadingState
          variant="section"
          label={t('references.loading')}
        />
      ) : relations.data.length === 0 ? (
        <p className={classes['note']}>{t('relations.none')}</p>
      ) : (
        <ul
          className={classes['plainList']}
          aria-label={t('relations.title')}
        >
          {relations.data.map((relation: PageRelation): ReactElement => (
            <li
              key={relation.id}
              className={classes['relation']}
            >
              <Box className={classes['relationMain']}>
                {relation.target.kind === 'page' ? (
                  <Link
                    to={spacePagePath(relation.target.spaceKey, relation.target.id)}
                    className={classes['relationLink']}
                  >
                    <PageIcon
                      kind={relation.target.pageKind}
                      icon={relation.target.icon}
                      color={relation.target.iconColor}
                    />
                    {relation.target.title}
                  </Link>
                ) : (
                  <Link
                    to={ticketShortPath(relation.target.key)}
                    className={classes['relationLink']}
                  >
                    <span className={classes['keyCell']}>{relation.target.key}</span>{' '}
                    {relation.target.title}
                  </Link>
                )}
                {relation.note !== '' && <span className={classes['faint']}>{relation.note}</span>}
              </Box>
              {access.edit && (
                <DefaultButton
                  size="sm"
                  aria-label={t('relations.remove', { title: relation.target.title })}
                  disabled={remove.isPending}
                  onClick={(): void => remove.mutate(relation.id)}
                >
                  {t('relations.removeShort')}
                </DefaultButton>
              )}
            </li>
          ))}
        </ul>
      )}
      {access.edit && (
        <Box className={classes['relationAdd']}>
          <RelationPicker
            pageId={page.id}
            onPick={(target: RelationTarget): void => setPending(target)}
          />
          {pending !== null && (
            <>
              <TextField
                size="sm"
                label={t('relations.note')}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  setNote(event.currentTarget.value)
                }
              />
              <DefaultButton
                size="sm"
                loading={add.isPending}
                onClick={(): void => submit(pending)}
              >
                {t('relations.submit')}
              </DefaultButton>
            </>
          )}
          {add.isError && <SpaceError error={add.error} />}
        </Box>
      )}
    </section>
  )
}
