-- Import Confluence : ce qui a été écrit d'une page importée (version de la source, date de modification posée),
-- pour ne mettre à jour que sur une version plus récente et ne pas écraser une modification faite dans Jalon.
-- Additive : une table neuve.

-- CreateTable
CREATE TABLE "imported_page" (
    "page_id" UUID NOT NULL,
    "source_version" INTEGER NOT NULL,
    "stamped_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "imported_page_pkey" PRIMARY KEY ("page_id")
);

-- AddForeignKey
ALTER TABLE "imported_page" ADD CONSTRAINT "imported_page_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;
