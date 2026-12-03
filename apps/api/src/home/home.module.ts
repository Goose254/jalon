// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { HomeBlocksRepo } from './home-blocks.repo.js'
import { HomeVisitRepo } from './home-visit.repo.js'
import { HomeController } from './home.controller.js'
import { HomeService } from './home.service.js'
import { RecentViewRepo } from './recent-view.repo.js'
import { NotificationsModule } from '../notifications/notifications.module.js'
import { PageFavouritesModule } from '../page-favourites/page-favourites.module.js'

/** L'accueil d'une personne : ses blocs, ses consultations récentes, sa dernière visite. */
@Module({
  imports: [NotificationsModule, PageFavouritesModule],
  providers: [HomeBlocksRepo, HomeVisitRepo, RecentViewRepo, HomeService],
  controllers: [HomeController],
})
export class HomeModule {}
