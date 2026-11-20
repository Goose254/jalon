// -- Imports bibliothèques --
import type { CSSProperties, KeyboardEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/pages/projects/roadmap/Roadmap.module.css'
import { TimelineHeader } from '@/pages/projects/roadmap/TimelineHeader'
import { TimelineRow } from '@/pages/projects/roadmap/TimelineRow'
import { VersionFlags } from '@/pages/projects/roadmap/VersionFlags'
import { MONTH_REM } from '@/pages/projects/roadmap/roadmap.constants'
import type {
  EpicPlacement,
  TimelineProps,
  VersionFlag,
} from '@/pages/projects/roadmap/roadmap.types'
import { xOf } from '@/pages/projects/roadmap/roadmap.utils'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

/** Largeur d'un rem en pixels, pour convertir la largeur d'un mois en distance de défilement. */
const remInPixels = (): number =>
  parseFloat(getComputedStyle(document.documentElement).fontSize) || 16

/**
 * Ligne de temps : les mois en en-tête, une rangée par epic, les versions en repères verticaux et la ligne
 * d'aujourd'hui. La zone défile à l'horizontale ; au clavier, les flèches avancent d'un mois, Début et Fin vont
 * aux extrémités.
 */
export const Timeline = ({
  projectId,
  range,
  zoom,
  placements,
  flags,
  lanes,
  today,
  scrollRef,
}: TimelineProps): ReactElement => {
  const { t } = useTranslation('releases')
  const todayX: number = xOf(today, range)
  const todayVisible: boolean = todayX >= 0 && todayX < range.months

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const area: HTMLDivElement = event.currentTarget
    const month: number = MONTH_REM[zoom] * remInPixels()
    const moves: Record<string, () => void> = {
      ArrowRight: (): void => area.scrollBy({ left: month }),
      ArrowLeft: (): void => area.scrollBy({ left: -month }),
      PageDown: (): void => area.scrollBy({ left: area.clientWidth * 0.8 }),
      PageUp: (): void => area.scrollBy({ left: -area.clientWidth * 0.8 }),
      Home: (): void => area.scrollTo({ left: 0 }),
      End: (): void => area.scrollTo({ left: area.scrollWidth }),
    }
    const move: (() => void) | undefined = moves[event.key]
    if (move !== undefined && event.target === area) {
      event.preventDefault()
      move()
    }
  }

  return (
    // La zone défile et prend le focus : c'est ce qui rend la ligne de temps utilisable au clavier.
    <Box
      ref={scrollRef}
      className={classes['scroller']}
      role="region"
      aria-label={t('roadmap.timeline')}
      tabIndex={0}
      onKeyDown={onKeyDown}
      style={
        {
          '--jl-months': range.months,
          '--jl-month-w': `${MONTH_REM[zoom]}rem`,
        } as CSSProperties
      }
    >
      <Box className={classes['grid']}>
        <Box
          className={classes['lines']}
          aria-hidden="true"
        >
          {flags.map((flag: VersionFlag): ReactElement => (
            <span
              key={flag.version.id}
              className={classes['versionLine']}
              style={{ '--jl-x': flag.x } as CSSProperties}
            />
          ))}
          {todayVisible && (
            <span
              className={classes['todayLine']}
              style={{ '--jl-x': todayX } as CSSProperties}
              title={t('roadmap.todayLine', { date: formatCalendarDate(today) })}
            />
          )}
        </Box>
        <TimelineHeader
          range={range}
          todayX={todayVisible ? todayX : null}
        />
        <VersionFlags
          projectId={projectId}
          flags={flags}
          lanes={lanes}
        />
        {placements.map((placement: EpicPlacement): ReactElement => (
          <TimelineRow
            key={placement.epic.id}
            projectId={projectId}
            placement={placement}
          />
        ))}
      </Box>
    </Box>
  )
}
