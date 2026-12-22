-- Additive : les récurrences d'un projet et le journal de leurs occurrences.
-- CreateTable
CREATE TABLE "ticket_recurrence" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "type_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" JSONB,
    "priority" "issue_priority" NOT NULL DEFAULT 'medium',
    "labels" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "assignee_target" TEXT NOT NULL DEFAULT 'nobody',
    "assignee_id" UUID,
    "due_days" INTEGER,
    "schedule" JSONB NOT NULL,
    "wait_for_previous" BOOLEAN NOT NULL DEFAULT false,
    "next_run_at" TIMESTAMPTZ(3),
    "occurrences" INTEGER NOT NULL DEFAULT 0,
    "failures" INTEGER NOT NULL DEFAULT 0,
    "paused_at" TIMESTAMPTZ(3),
    "last_issue_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ticket_recurrence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_recurrence_run" (
    "id" UUID NOT NULL,
    "recurrence_id" UUID NOT NULL,
    "occurrence" TIMESTAMPTZ(3),
    "outcome" TEXT NOT NULL,
    "reason" TEXT,
    "issue_id" UUID,
    "issue_key" TEXT,
    "issue_number" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_recurrence_run_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ticket_recurrence_project_id_created_at_idx" ON "ticket_recurrence"("project_id", "created_at");

-- CreateIndex
CREATE INDEX "ticket_recurrence_enabled_next_run_at_idx" ON "ticket_recurrence"("enabled", "next_run_at");

-- CreateIndex
CREATE INDEX "ticket_recurrence_last_issue_id_idx" ON "ticket_recurrence"("last_issue_id");

-- CreateIndex
CREATE INDEX "ticket_recurrence_run_recurrence_id_created_at_idx" ON "ticket_recurrence_run"("recurrence_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_recurrence_run_recurrence_id_occurrence_key" ON "ticket_recurrence_run"("recurrence_id", "occurrence");

-- AddForeignKey
ALTER TABLE "ticket_recurrence" ADD CONSTRAINT "ticket_recurrence_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_recurrence" ADD CONSTRAINT "ticket_recurrence_last_issue_id_fkey" FOREIGN KEY ("last_issue_id") REFERENCES "issue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_recurrence_run" ADD CONSTRAINT "ticket_recurrence_run_recurrence_id_fkey" FOREIGN KEY ("recurrence_id") REFERENCES "ticket_recurrence"("id") ON DELETE CASCADE ON UPDATE CASCADE;
