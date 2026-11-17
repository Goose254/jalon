-- Co-édition des pages : l'état Yjs du contenu, le texte brut dérivé et l'indicateur d'un état qui ne donne pas un
-- document valide. Additive : une table neuve et deux colonnes avec valeur par défaut.

-- AlterTable
ALTER TABLE "page" ADD COLUMN     "content_flagged" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "content_text" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "page_ydoc" (
    "page_id" UUID NOT NULL,
    "state" BYTEA NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_ydoc_pkey" PRIMARY KEY ("page_id")
);

-- AddForeignKey
ALTER TABLE "page_ydoc" ADD CONSTRAINT "page_ydoc_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;
