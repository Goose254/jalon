// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { ConfluenceImporter } from './confluence/confluence-importer.js'
import { ConfluenceStateRepo } from './confluence/confluence-state.repo.js'
import { ConfluenceWriteRepo } from './confluence/confluence-write.repo.js'
import { JiraImporter } from './jira/jira-importer.js'
import { JiraStateRepo } from './jira/jira-state.repo.js'
import { JiraWriteRepo } from './jira/jira-write.repo.js'
import { AttachmentStorageModule } from '../attachments/attachment-storage.module.js'
import { CollabModule } from '../collab/collab.module.js'

/**
 * Les imports depuis Jira et depuis Confluence : lecture de l'état, écritures, rangement des pièces jointes. Le contenu
 * des pages ne s'écrit que par la co-édition, donc le module de co-édition est importé : sans serveur HTTP, la
 * passerelle ne s'ouvre sur rien et seul le serveur de documents sert.
 */
@Module({
  imports: [AttachmentStorageModule, CollabModule],
  providers: [
    JiraStateRepo,
    JiraWriteRepo,
    JiraImporter,
    ConfluenceStateRepo,
    ConfluenceWriteRepo,
    ConfluenceImporter,
  ],
  exports: [JiraImporter, ConfluenceImporter],
})
export class ImportModule {}
