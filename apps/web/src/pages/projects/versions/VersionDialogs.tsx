// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { ArchiveVersionDialog } from '@/pages/projects/versions/ArchiveVersionDialog'
import { DeleteVersionDialog } from '@/pages/projects/versions/DeleteVersionDialog'
import { ReleaseDialog } from '@/pages/projects/versions/ReleaseDialog'
import { VersionFormDialog } from '@/pages/projects/versions/VersionFormDialog'
import type { VersionDialogsProps } from '@/pages/projects/versions/versions.types'
import type { Version } from '@/types/releases/releases.types'

/** Version visée par une boîte, relue dans la liste à jour : ses totaux ont pu changer depuis l'ouverture. */
const fresh = (target: Version | null, versions: readonly Version[]): Version | null =>
  versions.find((version: Version): boolean => version.id === target?.id) ?? target

/** Clé de la boîte de modification : elle repart de zéro quand la version change, pour ne pas rouvrir sur d'anciennes valeurs. */
const formKey = (version: Version | null): string =>
  version === null
    ? 'new'
    : [version.id, version.name, version.description, version.startDate, version.releaseDate].join(
        '|',
      )

/** Les boîtes de dialogue d'une version : création et modification, publication, archivage et suppression. */
export const VersionDialogs = ({
  projectId,
  versions,
  dialogs,
  onRemoved,
}: VersionDialogsProps): ReactElement => (
  <>
    <VersionFormDialog
      key={formKey(fresh(dialogs.form.item, versions))}
      projectId={projectId}
      version={fresh(dialogs.form.item, versions)}
      opened={dialogs.form.opened}
      onClose={dialogs.form.close}
    />
    <ReleaseDialog
      key={`release:${dialogs.release.item?.id ?? ''}`}
      projectId={projectId}
      version={fresh(dialogs.release.item, versions)}
      versions={versions}
      opened={dialogs.release.opened}
      onClose={dialogs.release.close}
    />
    <ArchiveVersionDialog
      key={`archive:${dialogs.archive.item?.id ?? ''}`}
      projectId={projectId}
      version={fresh(dialogs.archive.item, versions)}
      opened={dialogs.archive.opened}
      onClose={dialogs.archive.close}
    />
    <DeleteVersionDialog
      key={`remove:${dialogs.remove.item?.id ?? ''}`}
      projectId={projectId}
      version={fresh(dialogs.remove.item, versions)}
      opened={dialogs.remove.opened}
      onClose={dialogs.remove.close}
      onDone={onRemoved}
    />
  </>
)
