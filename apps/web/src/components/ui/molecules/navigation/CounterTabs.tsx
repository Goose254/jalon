// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Tabs } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import classes from '@/components/ui/molecules/navigation/Navigation.module.css'
import type {
  CounterTabItem,
  CounterTabsProps,
} from '@/components/ui/molecules/types/navigation.types'

/** Onglets soulignés ; un compteur éventuel s'affiche en pastille d'alerte après le libellé. */
export const CounterTabs = ({ items, value, onChange }: CounterTabsProps): ReactElement => {
  return (
    <Tabs
      value={value}
      keepMounted={false}
      onChange={(next: string | null): void => {
        if (next !== null) {
          onChange(next)
        }
      }}
      classNames={{ list: classes['tabsList'], tab: classes['tab'], panel: classes['tabPanel'] }}
    >
      <Tabs.List>
        {items.map((item: CounterTabItem): ReactElement => {
          return (
            <Tabs.Tab
              key={item.value}
              value={item.value}
            >
              {item.label}
              {item.count !== undefined && (
                <span className={classes['tabCount']}>
                  <StatusBadge tone="warn">{item.count}</StatusBadge>
                </span>
              )}
            </Tabs.Tab>
          )
        })}
      </Tabs.List>
      {items.map((item: CounterTabItem): ReactElement | null => {
        return item.panel === undefined ? null : (
          <Tabs.Panel
            key={item.value}
            value={item.value}
          >
            {item.panel}
          </Tabs.Panel>
        )
      })}
    </Tabs>
  )
}
