-- Tickets : types, statuts, workflow, tickets, étiquettes et historique. Additive : aucune table existante n'est modifiée ;
-- les projets existants reçoivent les valeurs par défaut en fin de fichier.

-- CreateEnum
CREATE TYPE "issue_status_category" AS ENUM ('todo', 'in_progress', 'done');

-- CreateEnum
CREATE TYPE "issue_priority" AS ENUM ('lowest', 'low', 'medium', 'high', 'highest');

-- CreateTable
CREATE TABLE "project_issue_counter" (
    "project_id" UUID NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "project_issue_counter_pkey" PRIMARY KEY ("project_id")
);

-- CreateTable
CREATE TABLE "issue_type" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'task',
    "color" TEXT NOT NULL DEFAULT 'blue',
    "is_epic" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issue_type_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issue_status" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" "issue_status_category" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issue_status_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_transition" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "from_status_id" UUID,
    "to_status_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workflow_transition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_transition_role" (
    "transition_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,

    CONSTRAINT "workflow_transition_role_pkey" PRIMARY KEY ("transition_id","role_id")
);

-- CreateTable
CREATE TABLE "issue" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "type_id" UUID NOT NULL,
    "status_id" UUID NOT NULL,
    "priority" "issue_priority" NOT NULL DEFAULT 'medium',
    "title" TEXT NOT NULL,
    "description" JSONB,
    "reporter_id" UUID,
    "assignee_id" UUID,
    "parent_id" UUID,
    "due_date" DATE,
    "custom" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "issue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "label" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "label_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issue_label" (
    "issue_id" UUID NOT NULL,
    "label_id" UUID NOT NULL,

    CONSTRAINT "issue_label_pkey" PRIMARY KEY ("issue_id","label_id")
);

-- CreateTable
CREATE TABLE "issue_change" (
    "id" UUID NOT NULL,
    "issue_id" UUID NOT NULL,
    "actor_id" UUID,
    "field" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issue_change_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "issue_type_project_id_name_key" ON "issue_type"("project_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "issue_status_project_id_name_key" ON "issue_status"("project_id", "name");

-- CreateIndex
CREATE INDEX "workflow_transition_project_id_idx" ON "workflow_transition"("project_id");

-- CreateIndex
CREATE INDEX "workflow_transition_from_status_id_idx" ON "workflow_transition"("from_status_id");

-- CreateIndex
CREATE INDEX "workflow_transition_to_status_id_idx" ON "workflow_transition"("to_status_id");

-- CreateIndex
CREATE INDEX "workflow_transition_role_role_id_idx" ON "workflow_transition_role"("role_id");

-- CreateIndex
CREATE INDEX "issue_project_id_status_id_idx" ON "issue"("project_id", "status_id");

-- CreateIndex
CREATE INDEX "issue_project_id_assignee_id_idx" ON "issue"("project_id", "assignee_id");

-- CreateIndex
CREATE INDEX "issue_type_id_idx" ON "issue"("type_id");

-- CreateIndex
CREATE INDEX "issue_status_id_idx" ON "issue"("status_id");

-- CreateIndex
CREATE INDEX "issue_parent_id_idx" ON "issue"("parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "issue_project_id_number_key" ON "issue"("project_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "label_project_id_name_key_key" ON "label"("project_id", "name_key");

-- CreateIndex
CREATE INDEX "issue_label_label_id_idx" ON "issue_label"("label_id");

-- CreateIndex
CREATE INDEX "issue_change_issue_id_created_at_idx" ON "issue_change"("issue_id", "created_at");

-- AddForeignKey
ALTER TABLE "project_issue_counter" ADD CONSTRAINT "project_issue_counter_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_type" ADD CONSTRAINT "issue_type_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_status" ADD CONSTRAINT "issue_status_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_transition" ADD CONSTRAINT "workflow_transition_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_transition" ADD CONSTRAINT "workflow_transition_from_status_id_fkey" FOREIGN KEY ("from_status_id") REFERENCES "issue_status"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_transition" ADD CONSTRAINT "workflow_transition_to_status_id_fkey" FOREIGN KEY ("to_status_id") REFERENCES "issue_status"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_transition_role" ADD CONSTRAINT "workflow_transition_role_transition_id_fkey" FOREIGN KEY ("transition_id") REFERENCES "workflow_transition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_transition_role" ADD CONSTRAINT "workflow_transition_role_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue" ADD CONSTRAINT "issue_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue" ADD CONSTRAINT "issue_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "issue_type"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue" ADD CONSTRAINT "issue_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "issue_status"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue" ADD CONSTRAINT "issue_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue" ADD CONSTRAINT "issue_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue" ADD CONSTRAINT "issue_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "issue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "label" ADD CONSTRAINT "label_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_label" ADD CONSTRAINT "issue_label_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_label" ADD CONSTRAINT "issue_label_label_id_fkey" FOREIGN KEY ("label_id") REFERENCES "label"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_change" ADD CONSTRAINT "issue_change_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_change" ADD CONSTRAINT "issue_change_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Valeurs par défaut des projets existants : compteur de tickets, types, statuts et une transition "depuis n'importe quel statut" par statut, ouverte à tous.
INSERT INTO "project_issue_counter" ("project_id") SELECT "id" FROM "project";

INSERT INTO "issue_type" ("id", "project_id", "name", "icon", "color", "is_epic", "position")
SELECT gen_random_uuid(), p."id", t."name", t."icon", t."color", t."is_epic", t."position"
FROM "project" p
CROSS JOIN (VALUES
  ('Epic', 'epic', 'violet', true, 0),
  ('Story', 'story', 'green', false, 1),
  ('Tâche', 'task', 'blue', false, 2),
  ('Bug', 'bug', 'red', false, 3)
) AS t("name", "icon", "color", "is_epic", "position");

INSERT INTO "issue_status" ("id", "project_id", "name", "category", "position")
SELECT gen_random_uuid(), p."id", s."name", s."category"::"issue_status_category", s."position"
FROM "project" p
CROSS JOIN (VALUES
  ('À faire', 'todo', 0),
  ('En cours', 'in_progress', 1),
  ('Examiner', 'in_progress', 2),
  ('Terminé', 'done', 3)
) AS s("name", "category", "position");

INSERT INTO "workflow_transition" ("id", "project_id", "name", "from_status_id", "to_status_id")
SELECT gen_random_uuid(), s."project_id", s."name", NULL, s."id" FROM "issue_status" s;
