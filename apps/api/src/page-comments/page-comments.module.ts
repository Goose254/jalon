// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { PageCommentRepo } from './page-comment.repo.js'
import { PageCommentService } from './page-comment.service.js'
import { PageCommentsController } from './page-comments.controller.js'
import { NotificationsModule } from '../notifications/notifications.module.js'
import { PagesModule } from '../pages/pages.module.js'

@Module({
  imports: [PagesModule, NotificationsModule],
  providers: [PageCommentRepo, PageCommentService],
  controllers: [PageCommentsController],
  exports: [PageCommentService],
})
export class PageCommentsModule {}
