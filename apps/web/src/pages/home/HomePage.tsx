// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_HOME_LAYOUT, type HomeBlockRef } from '@jalon/shared'
import { Box } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useHomeQuery } from '@/hooks/overview/useHomeQueries'
import classes from '@/pages/home/Home.module.css'
import { QuickCreate } from '@/pages/home/QuickCreate'
import { CustomiseBar } from '@/pages/home/layout/CustomiseBar'
import { HomeBoard } from '@/pages/home/layout/HomeBoard'
import { HOME_BLOCKS, HOME_STACKED_QUERY } from '@/pages/home/layout/homeBlocks.constants'
import { useHomeCustomise } from '@/pages/home/layout/useHomeCustomise'
import type { HomeFilterBlock } from '@/types/overview/home.types'

/**
 * Accueil : ce qui compte pour la personne maintenant, lu en un appel borné et limité à ce qu'elle lit. Les blocs
 * suivent la disposition enregistrée avec le compte (par défaut : à gauche ce qu'elle a à faire et ce qui s'est
 * passé, à droite notifications, suivis, sprints, pages et consultations récentes) ; « Personnaliser » la modifie.
 */
export const HomePage = (): ReactElement => {
  const { t } = useTranslation('overview')
  const query = useHomeQuery()
  const home = query.data
  const stacked: boolean =
    useMediaQuery(HOME_STACKED_QUERY, undefined, { getInitialValueInEffect: false }) === true

  const servedName = (ref: HomeBlockRef): string =>
    ref.type === 'filter'
      ? (home?.filters.find((block: HomeFilterBlock): boolean => block.id === ref.filterId)?.name ??
        t('home.filter.fallback'))
      : t(HOME_BLOCKS[ref.type])
  const customise = useHomeCustomise(home?.layout ?? DEFAULT_HOME_LAYOUT, stacked, servedName)

  return (
    <>
      <PageHeader
        title={t('home.title')}
        subtitle={t('home.subtitle')}
        actions={
          <Box className={classes['actions']}>
            <QuickCreate />
            {home !== undefined && !customise.editing && (
              <Box className="jl-field-row-end">
                <DefaultButton
                  size="sm"
                  onClick={customise.start}
                >
                  {t('home.customise.start')}
                </DefaultButton>
              </Box>
            )}
          </Box>
        }
      />
      <Box
        className="jl-sr-only"
        aria-live="polite"
      >
        {customise.announcement}
      </Box>
      {query.isError && (
        <Box className={classes['help']}>
          <InlineAlert tone="danger">{t('home.failed')}</InlineAlert>
          <SecondaryButton onClick={(): void => void query.refetch()}>
            {t('home.retry')}
          </SecondaryButton>
        </Box>
      )}
      {home === undefined && !query.isError && <LoadingState variant="page" />}
      {home !== undefined && (
        <>
          {customise.editing && <CustomiseBar customise={customise} />}
          <HomeBoard
            home={home}
            customise={customise}
            stacked={stacked}
            pending={customise.editing || query.isFetching}
          />
        </>
      )}
    </>
  )
}
