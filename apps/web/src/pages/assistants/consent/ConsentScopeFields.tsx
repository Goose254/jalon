// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { ChoiceCard } from '@/components/ui/molecules/security/ChoiceCard'
import classes from '@/pages/assistants/consent/Consent.module.css'
import type { ConsentChoices, ConsentScopeFieldsProps } from '@/pages/assistants/consent/types'
import type { ConsentChoice } from '@/types/assistants/assistants.types'

/** Ajoute ou retire un identifiant d'une liste cochée. */
const toggled = (list: readonly string[], id: string, on: boolean): string[] =>
  on ? [...list, id] : list.filter((item: string): boolean => item !== id)

/**
 * Où l'assistant peut agir : tous les projets et espaces de la personne, ou une sélection parmi ceux qu'elle lit. Une
 * sélection vide n'est pas une approbation : le formulaire la refuse.
 */
export const ConsentScopeFields = ({
  projects,
  spaces,
  choices,
  onChange,
  disabled,
}: ConsentScopeFieldsProps): ReactElement => {
  const { t } = useTranslation('auth')
  const set = (patch: Partial<ConsentChoices>): void => onChange({ ...choices, ...patch })
  const nothing: boolean = projects.length + spaces.length === 0

  const list = (
    title: string,
    items: readonly ConsentChoice[],
    field: 'projects' | 'spaces',
  ): ReactElement | null =>
    items.length === 0 ? null : (
      <>
        <p className={classes['choicesTitle']}>{title}</p>
        {items.map((item: ConsentChoice): ReactElement => (
          <CheckField
            key={item.id}
            label={`${item.key} - ${item.name}`}
            checked={choices[field].includes(item.id)}
            disabled={disabled}
            onChange={(on: boolean): void => set({ [field]: toggled(choices[field], item.id, on) })}
          />
        ))}
      </>
    )

  return (
    <fieldset className={classes['group']}>
      <legend className={classes['legend']}>{t('consent.scope.legend')}</legend>
      <ChoiceCard
        name="scope"
        value="all"
        checked={choices.everything}
        onChange={(): void => set({ everything: true })}
        icon="folder"
        title={t('consent.scope.all')}
        description={t('consent.scope.allText')}
      />
      <ChoiceCard
        name="scope"
        value="some"
        checked={!choices.everything}
        onChange={(): void => set({ everything: false })}
        icon="check"
        title={t('consent.scope.some')}
        description={t('consent.scope.someText')}
      />
      {!choices.everything && (
        <Box className={classes['choices']}>
          {nothing ? (
            <p className={classes['note']}>{t('consent.scope.nothing')}</p>
          ) : (
            <>
              {list(t('consent.scope.projects'), projects, 'projects')}
              {list(t('consent.scope.spaces'), spaces, 'spaces')}
            </>
          )}
        </Box>
      )}
    </fieldset>
  )
}
