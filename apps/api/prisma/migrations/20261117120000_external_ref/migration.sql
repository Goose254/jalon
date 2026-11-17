-- Références externes : ce qu'un import a créé, pour qu'un import relancé ne le recrée pas. Additive : aucune table existante
-- n'est modifiée.

-- CreateTable
CREATE TABLE "external_ref" (
    "id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "external_ref_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "external_ref_entity_id_idx" ON "external_ref"("entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "external_ref_source_kind_external_id_key" ON "external_ref"("source", "kind", "external_id");
