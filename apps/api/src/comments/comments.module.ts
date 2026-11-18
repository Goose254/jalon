// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { CommentRepo } from './comment.repo.js'
import { CommentService } from './comment.service.js'
import { CommentsController } from './comments.controller.js'
import { IssuesModule } from '../issues/issues.module.js'
import { NotificationsModule } from '../notifications/notifications.module.js'

@Module({
  imports: [IssuesModule, NotificationsModule],
  providers: [CommentRepo, CommentService],
  controllers: [CommentsController],
  exports: [CommentService],
})
export class CommentsModule {}
