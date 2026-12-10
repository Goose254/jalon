-- Règles d'automatisation par projet, leur journal d'exécutions et leurs repères par ticket. Additive : trois tables
-- neuves, trois colonnes nullables et une valeur d'énumération ; aucune donnée existante touchée.

-- AlterEnum
ALTER TYPE "notification_kind" ADD VALUE 'automation';

-- AlterTable
ALTER TABLE "domain_event_outbox" ADD COLUMN     "origin_rule_id" UUID;

-- AlterTable
ALTER TABLE "issue_change" ADD COLUMN     "origin" JSONB;

-- AlterTable
ALTER TABLE "issue_comment" ADD COLUMN     "origin" JSONB;

-- CreateTable
CREATE TABLE "automation_rule" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "trigger_type" TEXT NOT NULL,
    "trigger" JSONB NOT NULL,
    "conditions" JSONB NOT NULL DEFAULT '{}',
    "actions" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "automation_rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_execution" (
    "id" UUID NOT NULL,
    "rule_id" UUID NOT NULL,
    "issue_id" UUID,
    "issue_key" TEXT NOT NULL,
    "occurrence" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automation_execution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_marker" (
    "rule_id" UUID NOT NULL,
    "issue_id" UUID NOT NULL,
    "occurrence" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "automation_marker_pkey" PRIMARY KEY ("rule_id","issue_id")
);

-- CreateIndex
CREATE INDEX "automation_rule_project_id_position_idx" ON "automation_rule"("project_id", "position");

-- CreateIndex
CREATE INDEX "automation_rule_trigger_type_enabled_idx" ON "automation_rule"("trigger_type", "enabled");

-- CreateIndex
CREATE INDEX "automation_execution_rule_id_created_at_idx" ON "automation_execution"("rule_id", "created_at");

-- CreateIndex
CREATE INDEX "automation_execution_rule_id_issue_id_idx" ON "automation_execution"("rule_id", "issue_id");

-- CreateIndex
CREATE INDEX "automation_execution_created_at_idx" ON "automation_execution"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "automation_execution_rule_id_occurrence_key" ON "automation_execution"("rule_id", "occurrence");

-- CreateIndex
CREATE INDEX "automation_marker_issue_id_idx" ON "automation_marker"("issue_id");

-- AddForeignKey
ALTER TABLE "automation_rule" ADD CONSTRAINT "automation_rule_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_execution" ADD CONSTRAINT "automation_execution_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "automation_rule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_marker" ADD CONSTRAINT "automation_marker_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "automation_rule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_marker" ADD CONSTRAINT "automation_marker_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;
