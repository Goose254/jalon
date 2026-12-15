// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { GuestMailService } from './guest-mail.service.js'
import { GuestRecipientRepo } from './guest-recipient.repo.js'
import { GuestScopeRepo } from './guest-scope.repo.js'

/**
 * Le socle de l'accès invité dont les commentaires ont besoin (le nombre de partages vivants d'un ticket, les
 * courriels aux invités) sans dépendre des routes des invités.
 */
@Module({
  providers: [GuestScopeRepo, GuestRecipientRepo, GuestMailService],
  exports: [GuestScopeRepo, GuestMailService],
})
export class GuestCoreModule {}
