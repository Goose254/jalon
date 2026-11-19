// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { EntityPicker } from '@/components/ui/molecules/pickers/EntityPicker'
import type { PickerItem, PickerStatus } from '@/components/ui/molecules/types/picker.types'
import { useDebouncedSearch } from '@/hooks/admin/useDebouncedSearch'
import { useSearchQuery } from '@/hooks/search/useSearchQuery'
import type { RelationPickerProps } from '@/pages/spaces/page/relations/relations.types'
import { SEARCH_MIN_LENGTH } from '@/services/search/search.service'
import type { SearchHit } from '@/types/search/search.types'
import type { RelationTarget } from '@/types/spaces/spaces.types'

/** Identifiant d'une option : le genre et la cible, pour retrouver ce que la personne a choisi. */
const optionId = (hit: SearchHit): string =>
  hit.kind === 'page' ? `page:${hit.id}` : `issue:${hit.key}`

const toItem = (hit: SearchHit): PickerItem =>
  hit.kind === 'page'
    ? { id: optionId(hit), primary: hit.title, secondary: hit.spaceKey }
    : { id: optionId(hit), primary: `${hit.key} ${hit.title}` }

/**
 * Choix de ce qu'on lie : une recherche différée dans les pages, les dossiers et les tickets que la personne lit,
 * dans tous les espaces. La page d'où part le lien est exclue des résultats.
 */
export const RelationPicker = ({ pageId, onPick }: RelationPickerProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const search = useDebouncedSearch()
  const enabled: boolean = search.query.length >= SEARCH_MIN_LENGTH
  const query = useSearchQuery(search.query, [])
  const hits: readonly SearchHit[] = (query.data ?? []).filter(
    (hit: SearchHit): boolean => hit.kind !== 'page' || hit.id !== pageId,
  )
  const status: PickerStatus = !enabled
    ? 'idle'
    : query.isError
      ? 'error'
      : query.isPending || search.query !== search.input.trim()
        ? 'loading'
        : 'ready'

  return (
    <EntityPicker
      label={t('relations.add')}
      texts={{
        placeholder: t('relations.placeholder'),
        hint: t('relations.hint'),
        empty: t('relations.empty'),
        loading: t('relations.searching'),
        error: t('relations.searchFailed'),
        clear: t('relations.clear'),
      }}
      items={hits.map(toItem)}
      status={status}
      value={null}
      search={search.input}
      onSearch={search.setInput}
      onSelect={(id: string): void => {
        const hit: SearchHit | undefined = hits.find(
          (candidate: SearchHit): boolean => optionId(candidate) === id,
        )
        if (hit === undefined) {
          return
        }
        const target: RelationTarget =
          hit.kind === 'page' ? { kind: 'page', id: hit.id } : { kind: 'issue', key: hit.key }
        onPick(target)
        search.setInput('')
      }}
      onClear={(): void => undefined}
    />
  )
}
