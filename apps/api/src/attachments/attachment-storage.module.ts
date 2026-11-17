// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AttachmentStorage } from './attachment-storage.js'
import { LocalAttachmentStorage } from './local-attachment-storage.js'

/** Le stockage des pièces jointes, seul : les tickets (suppression) et les routes de pièces jointes s'en servent. */
@Module({
  providers: [{ provide: AttachmentStorage, useClass: LocalAttachmentStorage }],
  exports: [AttachmentStorage],
})
export class AttachmentStorageModule {}
