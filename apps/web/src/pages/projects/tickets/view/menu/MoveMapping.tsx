// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import type { MoveMappingProps } from '@/pages/projects/tickets/view/menu/menu.types'
import type { DroppedValue, StatusMapping, TypeMapping } from '@/types/issues/actions.types'

const options = (
  candidates: readonly { id: string; name: string }[],
  placeholder: string,
): SelectOption[] => [
  { value: '', label: placeholder },
  ...candidates.map((candidate: { id: string; name: string }): SelectOption => ({
    value: candidate.id,
    label: candidate.name,
  })),
]

/**
 * La correspondance d'un déplacement : chaque type et chaque statut du projet d'origine reçoit celui du même nom, ou
 * celui que la personne choisit ; puis ce que le déplacement vide et les valeurs de champs qu'il abandonne.
 */
export const MoveMapping = ({ plan, form, onChange }: MoveMappingProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const dropped: (DroppedValue & { ticket: string })[] = plan.tickets.flatMap(
    (ticket: MoveMappingProps['plan']['tickets'][number]): (DroppedValue & { ticket: string })[] =>
      ticket.dropped.map((value: DroppedValue): DroppedValue & { ticket: string } => ({
        ticket: ticket.key,
        ...value,
      })),
  )
  const hint = (auto: boolean, resolved: boolean): string | undefined =>
    auto ? t('move.auto') : resolved ? undefined : t('move.unmapped')

  return (
    <>
      <Box>
        {plan.types.map((mapping: TypeMapping): ReactElement => (
          <SelectField
            key={mapping.from.id}
            label={t('move.typeFor', { name: mapping.from.name })}
            hint={hint(mapping.auto, mapping.to !== null)}
            options={options(mapping.candidates, t('move.pick'))}
            value={mapping.to?.id ?? ''}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              onChange({
                ...form,
                typeMap: { ...form.typeMap, [mapping.from.id]: event.currentTarget.value },
              })
            }
          />
        ))}
        {plan.statuses.map((mapping: StatusMapping): ReactElement => (
          <SelectField
            key={mapping.from.id}
            label={t('move.statusFor', { name: mapping.from.name })}
            hint={hint(mapping.auto, mapping.to !== null)}
            options={options(mapping.candidates, t('move.pick'))}
            value={mapping.to?.id ?? ''}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              onChange({
                ...form,
                statusMap: { ...form.statusMap, [mapping.from.id]: event.currentTarget.value },
              })
            }
          />
        ))}
      </Box>
      {(plan.cleared.sprint !== null ||
        plan.cleared.fixVersion !== null ||
        plan.cleared.epic !== null) && (
        <Box>
          <strong>{t('move.cleared')}</strong>
          <ul>
            {plan.cleared.sprint !== null && (
              <li>{t('move.clearedSprint', { name: plan.cleared.sprint })}</li>
            )}
            {plan.cleared.fixVersion !== null && (
              <li>{t('move.clearedVersion', { name: plan.cleared.fixVersion })}</li>
            )}
            {plan.cleared.epic !== null && (
              <li>{t('move.clearedEpic', { key: plan.cleared.epic })}</li>
            )}
          </ul>
        </Box>
      )}
      {plan.cleared.detachedChildren > 0 && (
        <p>{t('move.detached', { count: plan.cleared.detachedChildren })}</p>
      )}
      {plan.tickets.length > 1 && <p>{t('move.subtasks', { count: plan.tickets.length - 1 })}</p>}
      {plan.tickets.some(
        (ticket: MoveMappingProps['plan']['tickets'][number]): boolean =>
          ticket.missingRequired.length > 0,
      ) && (
        <p role="alert">
          {t('move.missing', {
            fields: plan.tickets
              .flatMap(
                (ticket: MoveMappingProps['plan']['tickets'][number]): string[] =>
                  ticket.missingRequired,
              )
              .join(', '),
          })}
        </p>
      )}
      {dropped.length > 0 && (
        <Box>
          <strong>{t('move.dropped')}</strong>
          <p>{t('move.droppedText')}</p>
          <ul>
            {dropped.map(
              (value: DroppedValue & { ticket: string }, index: number): ReactElement => (
                <li key={`${value.ticket}-${value.key}-${index}`}>
                  {t('move.dropValue', {
                    ticket: value.ticket,
                    name: value.name,
                    value: value.value,
                  })}
                </li>
              ),
            )}
          </ul>
          <CheckField
            label={t('move.confirmDrops')}
            checked={form.confirmDrops}
            onChange={(checked: boolean): void => onChange({ ...form, confirmDrops: checked })}
          />
        </Box>
      )}
    </>
  )
}
