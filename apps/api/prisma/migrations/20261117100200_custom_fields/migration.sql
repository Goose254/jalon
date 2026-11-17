-- Champs personnalisés : définitions par projet et choix des champs à options. Additive : aucune table existante n'est modifiée.

-- CreateEnum
CREATE TYPE "custom_field_kind" AS ENUM ('text', 'long_text', 'number', 'date', 'select', 'multi_select');

-- CreateTable
CREATE TABLE "custom_field" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "kind" "custom_field_kind" NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "type_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "custom_field_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_field_option" (
    "id" UUID NOT NULL,
    "field_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "label_key" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "custom_field_option_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "custom_field_project_id_key_key" ON "custom_field"("project_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "custom_field_project_id_name_key_key" ON "custom_field"("project_id", "name_key");

-- CreateIndex
CREATE UNIQUE INDEX "custom_field_option_field_id_label_key_key" ON "custom_field_option"("field_id", "label_key");

-- AddForeignKey
ALTER TABLE "custom_field" ADD CONSTRAINT "custom_field_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_field_option" ADD CONSTRAINT "custom_field_option_field_id_fkey" FOREIGN KEY ("field_id") REFERENCES "custom_field"("id") ON DELETE CASCADE ON UPDATE CASCADE;

