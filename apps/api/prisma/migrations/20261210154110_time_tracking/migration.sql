-- Suivi du temps par projet. Additive : deux colonnes avec défaut ou nulles et une table neuve, aucune donnée existante
-- touchée.

-- AlterTable
ALTER TABLE "issue" ADD COLUMN     "time_estimate_minutes" INTEGER,
ADD CONSTRAINT "issue_time_estimate_minutes_check" CHECK ("time_estimate_minutes" IS NULL OR "time_estimate_minutes" >= 0);

-- AlterTable
ALTER TABLE "project" ADD COLUMN     "time_tracking_enabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "work_log" (
    "id" UUID NOT NULL,
    "issue_id" UUID NOT NULL,
    "user_id" UUID,
    "worked_on" DATE NOT NULL,
    "minutes" INTEGER NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "work_log_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "work_log_minutes_check" CHECK ("minutes" BETWEEN 1 AND 1440),
    CONSTRAINT "work_log_note_check" CHECK (char_length("note") <= 500)
);

-- Les sommes d'un ticket et le rapport d'un projet (par ses tickets) lisent par ticket et par jour ; la vue de ses
-- propres saisies lit par personne et par jour.
-- CreateIndex
CREATE INDEX "work_log_issue_id_worked_on_idx" ON "work_log"("issue_id", "worked_on");

-- CreateIndex
CREATE INDEX "work_log_user_id_worked_on_idx" ON "work_log"("user_id", "worked_on");

-- AddForeignKey
ALTER TABLE "work_log" ADD CONSTRAINT "work_log_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_log" ADD CONSTRAINT "work_log_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
