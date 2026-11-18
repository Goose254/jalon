// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import classes from '@/components/ui/organisms/layouts/shell/search/Search.module.css'
import { SearchOption } from '@/components/ui/organisms/layouts/shell/search/SearchOption'
import type { SearchPanelProps } from '@/components/ui/organisms/types/shell.types'
import type { SearchHit } from '@/types/search/search.types'

/**
 * Liste déroulante de la recherche : la case de portée, puis soit un message (chargement, échec, aucun résultat),
 * soit la liste de résultats. Le nombre de résultats est annoncé à part, sans déplacer le focus.
 */
export const SearchPanel = ({
  listboxId,
  results,
  state,
  active,
  optionId,
  onChoose,
  onHover,
  scope,
}: SearchPanelProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <Box className={classes['panel']}>
      {scope !== null && (
        <Box className={classes['scope']}>
          <CheckField
            label={t('shell.topbar.searchScope')}
            checked={scope.checked}
            onChange={scope.onChange}
          />
        </Box>
      )}
      <Box
        role="status"
        className={state === 'ready' ? 'jl-sr-only' : classes['message']}
      >
        {state === 'ready' && t('shell.topbar.searchCount', { count: results.length })}
        {state === 'loading' && t('shell.topbar.searchLoading')}
        {state === 'error' && t('shell.topbar.searchFailed')}
        {state === 'empty' && t('shell.topbar.searchEmpty')}
        {state === 'prompt' && t('shell.topbar.searchPrompt')}
      </Box>
      <ul
        id={listboxId}
        role="listbox"
        aria-label={t('shell.topbar.searchResults')}
        className={classes['list']}
        hidden={state !== 'ready'}
      >
        {results.map((hit: SearchHit, index: number): ReactElement => (
          <SearchOption
            key={hit.kind === 'issue' ? hit.key : hit.id}
            hit={hit}
            id={optionId(index)}
            active={index === active}
            onChoose={onChoose}
            onHover={(): void => onHover(index)}
          />
        ))}
      </ul>
    </Box>
  )
}
