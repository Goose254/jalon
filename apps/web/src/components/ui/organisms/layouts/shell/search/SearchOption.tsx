// -- Imports bibliothèques --
import type { MouseEvent, ReactElement } from 'react'

// -- Imports internes --
import { HighlightedText } from '@/components/ui/organisms/layouts/shell/search/HighlightedText'
import classes from '@/components/ui/organisms/layouts/shell/search/Search.module.css'
import type { SearchOptionProps } from '@/components/ui/organisms/types/shell.types'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'

/** Un résultat : clé, titre et extrait avec leurs passages surlignés, statut en toutes lettres. */
export const SearchOption = ({
  hit,
  id,
  active,
  onChoose,
  onHover,
}: SearchOptionProps): ReactElement => {
  return (
    // Le clavier passe par le champ de recherche, qui garde le focus ; l'option n'est jamais focalisée.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events
    <li
      id={id}
      role="option"
      aria-selected={active}
      className={classes['option']}
      data-active={active ? '' : undefined}
      // Garde le focus dans le champ : le clic choisit sans fermer la liste avant l'heure.
      onMouseDown={(event: MouseEvent<HTMLLIElement>): void => event.preventDefault()}
      onMouseMove={onHover}
      onClick={(): void => onChoose(hit)}
    >
      <span className={classes['optionHead']}>
        <span className={classes['optionKey']}>{hit.key}</span>
        <span className={classes['optionTitle']}>
          <HighlightedText
            text={hit.title}
            matches={hit.titleMatches}
          />
        </span>
        <StatusPill
          status={{ id: hit.key, name: hit.status.name, category: hit.status.category }}
        />
      </span>
      {hit.excerpt !== null && (
        <span className={classes['optionExcerpt']}>
          <HighlightedText
            text={hit.excerpt.text}
            matches={hit.excerpt.matches}
          />
        </span>
      )}
    </li>
  )
}
