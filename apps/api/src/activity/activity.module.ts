// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { ActivityController } from './activity.controller.js'
import { ActivityRepo } from './activity.repo.js'
import { ActivityService } from './activity.service.js'

/** Flux d'activité des projets : construit à la lecture depuis l'historique et les données du domaine. */
@Module({
  providers: [ActivityRepo, ActivityService],
  controllers: [ActivityController],
  exports: [ActivityService],
})
export class ActivityModule {}
