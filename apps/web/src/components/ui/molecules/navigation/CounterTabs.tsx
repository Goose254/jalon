// -- Imports bibliothèques --
import { useRef, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Tabs } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import classes from '@/components/ui/molecules/navigation/Navigation.module.css'
import { TabsOverflowMenu } from '@/components/ui/molecules/navigation/TabsOverflowMenu'
import type {
  CounterTabItem,
  CounterTabsProps,
} from '@/components/ui/molecules/types/navigation.types'
import { useSlidingMarker } from '@/hooks/useSlidingMarker'
import { useTabsFit } from '@/hooks/useTabsFit'

/**
 * Onglets soulignés ; un compteur éventuel s'affiche en pastille d'alerte après le libellé. Le soulignement est
 * un repère unique qui glisse d'un onglet à l'autre. Les onglets qui ne tiennent pas dans la largeur passent
 * dans un menu « Plus » en bout de barre : la barre ne défile jamais, et l'onglet actif y garde toujours sa place.
 */
export const CounterTabs = ({ items, value, onChange }: CounterTabsProps): ReactElement => {
  const { t } = useTranslation()
  const bar = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const ghost = useRef<HTMLDivElement>(null)
  const active: number = items.findIndex((item: CounterTabItem): boolean => item.value === value)
  const fitting: number = useTabsFit({ bar, ghost, count: items.length, active })
  useSlidingMarker({
    container: list,
    target: '[data-active]',
    items: '[role="tab"], button',
    watch: `${value}|${fitting}|${items.map((item: CounterTabItem): string => item.value).join(',')}`,
  })
  const kept: ReadonlySet<string> = new Set<string>([
    value,
    ...items
      .filter((item: CounterTabItem): boolean => item.value !== value)
      .slice(0, fitting)
      .map((item: CounterTabItem): string => item.value),
  ])
  const shown: readonly CounterTabItem[] = items.filter((item: CounterTabItem): boolean =>
    kept.has(item.value),
  )
  const hidden: readonly CounterTabItem[] = items.filter(
    (item: CounterTabItem): boolean => !kept.has(item.value),
  )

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
      <Box
        ref={bar}
        className={classes['tabsBar']}
      >
        <Tabs.List ref={list}>
          {shown.map((item: CounterTabItem): ReactElement => {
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
          {hidden.length > 0 && (
            <TabsOverflowMenu
              items={hidden}
              value={value}
              onChange={onChange}
            />
          )}
          <span
            className={classes['tabMarker']}
            aria-hidden="true"
          />
        </Tabs.List>
        {/* Rangée de mesure : mêmes onglets à leur largeur naturelle, invisible, sans texte lisible. */}
        <Box
          ref={ghost}
          className={`${classes['tabsList']} ${classes['tabsGhost']}`}
          aria-hidden="true"
          inert
        >
          {items.map((item: CounterTabItem): ReactElement => {
            return (
              <span
                key={item.value}
                className={`${classes['tab']} ${classes['ghostTab']}`}
                data-label={item.label}
                data-count={item.count}
              />
            )
          })}
          <span
            className={`${classes['tab']} ${classes['ghostTab']}`}
            data-label={t('ui.tabsMore')}
          />
        </Box>
      </Box>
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
