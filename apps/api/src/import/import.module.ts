// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { JiraImporter } from './jira/jira-importer.js'
import { JiraStateRepo } from './jira/jira-state.repo.js'
import { JiraWriteRepo } from './jira/jira-write.repo.js'
import { AttachmentStorageModule } from '../attachments/attachment-storage.module.js'

/** L'import depuis Jira : lecture de l'état, écriture d'un projet en une transaction, rangement des pièces jointes. */
@Module({
  imports: [AttachmentStorageModule],
  providers: [JiraStateRepo, JiraWriteRepo, JiraImporter],
  exports: [JiraImporter],
})
export class ImportModule {}
