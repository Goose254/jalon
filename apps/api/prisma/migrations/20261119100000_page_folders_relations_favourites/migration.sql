-- Documents : des dossiers (genre de page), une icône et une couleur facultatives, des liens explicites entre pages
-- ou vers un ticket, et les favoris par personne.
-- Additive : un type, trois colonnes à valeur par défaut, deux tables neuves.

-- CreateEnum
CREATE TYPE "page_kind" AS ENUM ('page', 'folder');

-- AlterTable
ALTER TABLE "page" ADD COLUMN     "icon" TEXT,
ADD COLUMN     "icon_color" TEXT,
ADD COLUMN     "kind" "page_kind" NOT NULL DEFAULT 'page';

-- CreateTable
CREATE TABLE "page_favourite" (
    "user_id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_favourite_pkey" PRIMARY KEY ("user_id","page_id")
);

-- CreateTable
CREATE TABLE "page_relation" (
    "id" UUID NOT NULL,
    "page_a_id" UUID NOT NULL,
    "page_b_id" UUID,
    "issue_id" UUID,
    "note" TEXT NOT NULL DEFAULT '',
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_relation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "page_favourite_page_id_idx" ON "page_favourite"("page_id");

-- CreateIndex
CREATE INDEX "page_relation_page_b_id_idx" ON "page_relation"("page_b_id");

-- CreateIndex
CREATE INDEX "page_relation_issue_id_idx" ON "page_relation"("issue_id");

-- CreateIndex
CREATE UNIQUE INDEX "page_relation_page_a_id_page_b_id_key" ON "page_relation"("page_a_id", "page_b_id");

-- CreateIndex
CREATE UNIQUE INDEX "page_relation_page_a_id_issue_id_key" ON "page_relation"("page_a_id", "issue_id");

-- AddForeignKey
ALTER TABLE "page_favourite" ADD CONSTRAINT "page_favourite_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_favourite" ADD CONSTRAINT "page_favourite_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_relation" ADD CONSTRAINT "page_relation_page_a_id_fkey" FOREIGN KEY ("page_a_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_relation" ADD CONSTRAINT "page_relation_page_b_id_fkey" FOREIGN KEY ("page_b_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_relation" ADD CONSTRAINT "page_relation_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_relation" ADD CONSTRAINT "page_relation_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Un lien a exactement une cible, et la paire de pages est rangée : la symétrie tient en une ligne unique.
ALTER TABLE "page_relation" ADD CONSTRAINT "page_relation_one_target"
  CHECK (("page_b_id" IS NULL) <> ("issue_id" IS NULL) AND ("page_b_id" IS NULL OR "page_a_id" < "page_b_id"));
