// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { RecurrenceRunRepo } from './recurrence-run.repo.js'
import { RecurrenceRunner } from './recurrence-runner.service.js'
import { RecurrenceTicket } from './recurrence-ticket.service.js'
import { RecurrenceRepo } from './recurrence.repo.js'
import { FieldsModule } from '../fields/fields.module.js'
import { IssuesModule } from '../issues/issues.module.js'
import { WorkflowModule } from '../workflow/workflow.module.js'

/** La création des tickets récurrents, sans route : ce que la maintenance importe. */
@Module({
  imports: [IssuesModule, FieldsModule, WorkflowModule],
  providers: [RecurrenceRepo, RecurrenceRunRepo, RecurrenceTicket, RecurrenceRunner],
  exports: [RecurrenceRepo, RecurrenceRunRepo, RecurrenceTicket, RecurrenceRunner],
})
export class RecurrenceCoreModule {}
