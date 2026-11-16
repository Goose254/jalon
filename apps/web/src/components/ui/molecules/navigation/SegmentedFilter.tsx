// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { SegmentedControl, type SegmentedControlItem } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/navigation/Navigation.module.css'
import type {
  SegmentedFilterOption,
  SegmentedFilterProps,
} from '@/components/ui/molecules/types/navigation.types'

/** Filtre à choix unique : segments côte à côte, avec le nombre d'éléments de chaque option. */
export const SegmentedFilter = ({
  options,
  value,
  onChange,
  label,
}: SegmentedFilterProps): ReactElement => {
  const data: SegmentedControlItem[] = options.map(
    (option: SegmentedFilterOption): SegmentedControlItem => ({
      value: option.value,
      label: (
        <>
          {option.label}
          {option.count !== undefined && (
            <span className={classes['segCount']}>{option.count}</span>
          )}
        </>
      ),
    }),
  )

  return (
    <SegmentedControl
      data={data}
      value={value}
      onChange={onChange}
      aria-label={label}
      withItemsBorders={false}
      classNames={{
        root: classes['segRoot'],
        indicator: classes['segIndicator'],
        control: classes['segControl'],
        label: classes['segLabel'],
      }}
    />
  )
}
