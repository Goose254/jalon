// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { PageFavouriteRepo } from './page-favourite.repo.js'
import { PageFavouritesController } from './page-favourites.controller.js'
import { PagesModule } from '../pages/pages.module.js'

@Module({
  imports: [PagesModule],
  providers: [PageFavouriteRepo],
  controllers: [PageFavouritesController],
  exports: [PageFavouriteRepo],
})
export class PageFavouritesModule {}
