-- Planification : rang, points, dates de début, sprints et versions. Additive : des colonnes avec défaut ou nullables sur
-- "issue" et "project", trois tables et trois types neufs ; aucune colonne ni table existante n'est modifiée ou retirée.
-- Le rang est comparé octet par octet (collation "C") pour que l'ordre de la base soit celui de JavaScript.

-- CreateEnum
CREATE TYPE "sprint_state" AS ENUM ('planned', 'active', 'closed');

-- CreateEnum
CREATE TYPE "sprint_snapshot_phase" AS ENUM ('start', 'end');

-- CreateEnum
CREATE TYPE "version_state" AS ENUM ('unreleased', 'released', 'archived');

-- AlterTable
ALTER TABLE "issue" ADD COLUMN     "points" DECIMAL(4,1),
ADD COLUMN     "rank" TEXT COLLATE "C" NOT NULL DEFAULT '',
ADD COLUMN     "sprint_id" UUID,
ADD COLUMN     "start_date" DATE,
ADD COLUMN     "version_id" UUID;

-- AlterTable
ALTER TABLE "project" ADD COLUMN     "sprints_enabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "sprint" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT NOT NULL DEFAULT '',
    "state" "sprint_state" NOT NULL DEFAULT 'planned',
    "position" INTEGER NOT NULL DEFAULT 0,
    "start_date" DATE,
    "end_date" DATE,
    "started_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sprint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sprint_issue_snapshot" (
    "id" UUID NOT NULL,
    "sprint_id" UUID NOT NULL,
    "phase" "sprint_snapshot_phase" NOT NULL,
    "issue_id" UUID,
    "issue_key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "points" DECIMAL(4,1),
    "done" BOOLEAN NOT NULL,

    CONSTRAINT "sprint_issue_snapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "version" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "start_date" DATE,
    "release_date" DATE,
    "state" "version_state" NOT NULL DEFAULT 'unreleased',
    "released_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "version_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sprint_project_id_state_position_idx" ON "sprint"("project_id", "state", "position");

-- CreateIndex
CREATE INDEX "sprint_issue_snapshot_sprint_id_phase_idx" ON "sprint_issue_snapshot"("sprint_id", "phase");

-- CreateIndex
CREATE INDEX "sprint_issue_snapshot_issue_id_idx" ON "sprint_issue_snapshot"("issue_id");

-- CreateIndex
CREATE INDEX "version_project_id_state_idx" ON "version"("project_id", "state");

-- CreateIndex
CREATE UNIQUE INDEX "version_project_id_name_key_key" ON "version"("project_id", "name_key");

-- CreateIndex
CREATE INDEX "issue_project_id_rank_idx" ON "issue"("project_id", "rank");

-- CreateIndex
CREATE INDEX "issue_project_id_status_id_rank_idx" ON "issue"("project_id", "status_id", "rank");

-- CreateIndex
CREATE INDEX "issue_project_id_sprint_id_rank_idx" ON "issue"("project_id", "sprint_id", "rank");

-- CreateIndex
CREATE INDEX "issue_version_id_idx" ON "issue"("version_id");

-- AddForeignKey
ALTER TABLE "issue" ADD CONSTRAINT "issue_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprint"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue" ADD CONSTRAINT "issue_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "version"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint" ADD CONSTRAINT "sprint_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint_issue_snapshot" ADD CONSTRAINT "sprint_issue_snapshot_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint_issue_snapshot" ADD CONSTRAINT "sprint_issue_snapshot_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "version" ADD CONSTRAINT "version_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Un seul sprint actif par projet : la base le garantit, le service le vérifie sous le verrou du projet.
CREATE UNIQUE INDEX "sprint_one_active_per_project" ON "sprint"("project_id") WHERE "state" = 'active';

-- Rang des tickets existants, dans l'ordre des numéros : une clé de cinq caractères (tête "d", quatre chiffres en
-- base 62 dans l'ordre des octets), la forme que la génération de clés de l'API reconnaît et prolonge.
UPDATE "issue" AS i
SET "rank" = 'd'
  || substr('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', ((r.n / 238328) % 62)::int + 1, 1)
  || substr('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', ((r.n / 3844) % 62)::int + 1, 1)
  || substr('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', ((r.n / 62) % 62)::int + 1, 1)
  || substr('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', (r.n % 62)::int + 1, 1)
FROM (
  SELECT "id", row_number() OVER (PARTITION BY "project_id" ORDER BY "number") - 1 AS n FROM "issue"
) AS r
WHERE i."id" = r."id";
