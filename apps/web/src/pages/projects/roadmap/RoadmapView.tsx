// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/pages/projects/roadmap/Roadmap.module.css'
import { RoadmapList } from '@/pages/projects/roadmap/RoadmapList'
import { RoadmapToolbar } from '@/pages/projects/roadmap/RoadmapToolbar'
import { Timeline } from '@/pages/projects/roadmap/Timeline'
import { UnscheduledList } from '@/pages/projects/roadmap/UnscheduledList'
import { MONTH_REM } from '@/pages/projects/roadmap/roadmap.constants'
import type {
  EpicPlacement,
  RoadmapRange,
  RoadmapViewProps,
  RoadmapZoom,
  SplitEpics,
  SplitVersions,
} from '@/pages/projects/roadmap/roadmap.types'
import {
  buildRange,
  placeEpic,
  splitEpics,
  splitVersions,
  versionFlags,
} from '@/pages/projects/roadmap/roadmap.utils'
import { useTimelineScroll } from '@/pages/projects/roadmap/useTimelineScroll'
import type { Epic, Version } from '@/types/releases/releases.types'
import { todayDate } from '@/utils/calendarDate.utils'

/**
 * Feuille de route : la ligne de temps (epics en barres ou en repères, versions en repères verticaux, ligne
 * d'aujourd'hui) à côté de la liste « à planifier », puis la vue en liste. Lecture seule : un clic ouvre l'epic.
 */
export const RoadmapView = ({ projectId, roadmap }: RoadmapViewProps): ReactElement => {
  const { t } = useTranslation('releases')
  const [zoom, setZoom] = useState<RoadmapZoom>('year')
  const today: string = todayDate()
  const epics: SplitEpics = splitEpics(roadmap.epics)
  const versions: SplitVersions = splitVersions(roadmap.versions)
  const range: RoadmapRange = buildRange(
    [
      ...epics.scheduled.flatMap((epic: Epic): (string | null)[] => [epic.startDate, epic.dueDate]),
      ...versions.dated.map((version: Version): string | null => version.releaseDate),
    ],
    today,
  )
  const { scrollRef, toToday } = useTimelineScroll(range, zoom, today)
  const { flags, lanes } = versionFlags(roadmap.versions, range, MONTH_REM[zoom])
  const placements: EpicPlacement[] = epics.scheduled.map((epic: Epic): EpicPlacement =>
    placeEpic(epic, range),
  )
  const dated: boolean = epics.scheduled.length > 0 || versions.dated.length > 0

  return (
    <>
      <RoadmapToolbar
        zoom={zoom}
        onZoom={setZoom}
        onToday={toToday}
      />
      <Box className={classes['layout']}>
        {dated ? (
          <Timeline
            projectId={projectId}
            range={range}
            zoom={zoom}
            placements={placements}
            flags={flags}
            lanes={lanes}
            today={today}
            scrollRef={scrollRef}
          />
        ) : (
          <p className={classes['note']}>{t('roadmap.empty.text')}</p>
        )}
        <UnscheduledList
          projectId={projectId}
          epics={epics.unscheduled}
          versions={versions.undated}
        />
      </Box>
      {roadmap.beyond > 0 && (
        <p className={classes['note']}>{t('roadmap.beyond', { count: roadmap.beyond })}</p>
      )}
      <RoadmapList
        projectId={projectId}
        roadmap={roadmap}
      />
    </>
  )
}
