-- Sous-tâches, clones et déplacements de tickets. Additive : une colonne, une valeur d'énumération et une table.

-- AlterEnum
ALTER TYPE "issue_link_type" ADD VALUE 'clones';

-- AlterTable
ALTER TABLE "issue_type" ADD COLUMN "is_subtask" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "issue_redirect" (
    "id" UUID NOT NULL,
    "issue_id" UUID NOT NULL,
    "old_project_id" UUID NOT NULL,
    "old_number" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issue_redirect_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "issue_redirect_issue_id_idx" ON "issue_redirect"("issue_id");

-- CreateIndex
CREATE UNIQUE INDEX "issue_redirect_old_project_id_old_number_key" ON "issue_redirect"("old_project_id", "old_number");

-- AddForeignKey
ALTER TABLE "issue_redirect" ADD CONSTRAINT "issue_redirect_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_redirect" ADD CONSTRAINT "issue_redirect_old_project_id_fkey" FOREIGN KEY ("old_project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Un type « Sous-tâche » dans chaque projet : celui qui porte déjà ce nom devient une sous-tâche (ses tickets n'ont alors
-- pas de parent à imposer tant qu'ils ne sont pas modifiés), les autres projets reçoivent un type neuf en fin de liste.
UPDATE "issue_type" SET "is_subtask" = true WHERE "name" = 'Sous-tâche' AND "is_epic" = false;

INSERT INTO "issue_type" ("id", "project_id", "name", "icon", "color", "is_epic", "is_subtask", "position")
SELECT gen_random_uuid(), p."id", 'Sous-tâche', 'subtask', 'grey', false, true,
       COALESCE((SELECT MAX(t."position") FROM "issue_type" t WHERE t."project_id" = p."id"), -1) + 1
FROM "project" p
WHERE NOT EXISTS (
    SELECT 1 FROM "issue_type" t WHERE t."project_id" = p."id" AND t."name" = 'Sous-tâche'
);
