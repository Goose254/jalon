// -- Imports bibliothèques --
import { useId, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/projects/versions/Versions.module.css'
import { VersionsTable } from '@/pages/projects/versions/VersionsTable'
import type { VersionGroupProps } from '@/pages/projects/versions/versions.types'

/** Groupe de versions sous un titre qui le replie ou le déplie ; les groupes publiées et archivées partent repliés. */
export const VersionGroup = ({
  name,
  defaultOpen,
  versions,
  ...table
}: VersionGroupProps): ReactElement => {
  const { t } = useTranslation('releases')
  const [open, setOpen] = useState<boolean>(defaultOpen)
  const panel: string = useId()
  const label: string = t(`versions.groups.${name}`)

  return (
    <Box
      component="section"
      className={classes['group']}
    >
      <h3 className={classes['groupTitle']}>
        <button
          type="button"
          className={classes['groupToggle']}
          aria-expanded={open}
          aria-controls={panel}
          aria-label={
            open ? t('versions.collapse', { group: label }) : t('versions.expand', { group: label })
          }
          onClick={(): void => setOpen(!open)}
        >
          <span
            className={classes['chevron']}
            data-open={open ? '' : undefined}
          >
            <Icon name="chevR" />
          </span>
          {t('versions.groupCount', { label, count: versions.length })}
        </button>
      </h3>
      <Box
        id={panel}
        hidden={!open}
      >
        {open &&
          (versions.length === 0 ? (
            <p className={classes['groupEmpty']}>{t('versions.empty.group')}</p>
          ) : (
            <VersionsTable
              {...table}
              versions={versions}
            />
          ))}
      </Box>
    </Box>
  )
}
