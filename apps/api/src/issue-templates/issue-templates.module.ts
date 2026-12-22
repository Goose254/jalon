// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { IssueTemplateRepo } from './issue-template.repo.js'
import { IssueTemplateService } from './issue-template.service.js'
import { IssueTemplatesController } from './issue-templates.controller.js'

@Module({
  providers: [IssueTemplateRepo, IssueTemplateService],
  controllers: [IssueTemplatesController],
  exports: [IssueTemplateService],
})
export class IssueTemplatesModule {}
