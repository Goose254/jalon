-- Archivage des tickets terminés. Additive : trois colonnes et deux index.

-- AlterTable
ALTER TABLE "issue" ADD COLUMN "archived_at" TIMESTAMPTZ(3),
ADD COLUMN "archived_by" UUID;

-- Les projets existants n'archivent rien seuls (colonne nulle) ; la valeur par défaut ne vaut que pour les projets créés ensuite.
ALTER TABLE "project" ADD COLUMN "auto_archive_days" INTEGER;
ALTER TABLE "project" ALTER COLUMN "auto_archive_days" SET DEFAULT 30;

-- CreateIndex
CREATE INDEX "issue_project_id_archived_at_idx" ON "issue"("project_id", "archived_at");

-- CreateIndex
CREATE INDEX "issue_number_idx" ON "issue"("number");

-- AddForeignKey
ALTER TABLE "issue" ADD CONSTRAINT "issue_archived_by_fkey" FOREIGN KEY ("archived_by") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
