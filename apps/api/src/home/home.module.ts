// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { HomeBlocksRepo } from './home-blocks.repo.js'
import { HomeFiltersService } from './home-filters.service.js'
import { HomeLayoutRepo } from './home-layout.repo.js'
import { HomeVisitRepo } from './home-visit.repo.js'
import { HomeController } from './home.controller.js'
import { HomeService } from './home.service.js'
import { RecentViewRepo } from './recent-view.repo.js'
import { FieldsModule } from '../fields/fields.module.js'
import { FiltersModule } from '../filters/filters.module.js'
import { IssuesModule } from '../issues/issues.module.js'
import { NotificationsModule } from '../notifications/notifications.module.js'
import { PageFavouritesModule } from '../page-favourites/page-favourites.module.js'

/** L'accueil d'une personne : ses blocs et leur disposition, ses consultations récentes, sa dernière visite. */
@Module({
  imports: [NotificationsModule, PageFavouritesModule, FiltersModule, IssuesModule, FieldsModule],
  providers: [
    HomeBlocksRepo,
    HomeLayoutRepo,
    HomeVisitRepo,
    RecentViewRepo,
    HomeFiltersService,
    HomeService,
  ],
  controllers: [HomeController],
})
export class HomeModule {}
