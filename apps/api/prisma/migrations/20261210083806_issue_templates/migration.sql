-- Modèles de ticket par projet. Additive : une table neuve, aucune donnée existante touchée.

-- CreateTable
CREATE TABLE "issue_template" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "type_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "title_prefix" TEXT NOT NULL DEFAULT '',
    "description" JSONB,
    "priority" "issue_priority",
    "labels" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "issue_template_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "issue_template_type_id_idx" ON "issue_template"("type_id");

-- CreateIndex
CREATE UNIQUE INDEX "issue_template_project_id_name_key_key" ON "issue_template"("project_id", "name_key");

-- AddForeignKey
ALTER TABLE "issue_template" ADD CONSTRAINT "issue_template_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_template" ADD CONSTRAINT "issue_template_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "issue_type"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Au plus un modèle par défaut par type : la base le garantit, le service retire l'ancien dans la même transaction.
CREATE UNIQUE INDEX "issue_template_one_default_per_type" ON "issue_template"("type_id") WHERE "is_default";
