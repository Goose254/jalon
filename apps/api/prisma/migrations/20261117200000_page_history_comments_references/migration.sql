-- Historique, commentaires, pièces jointes, références, recherche et pages orphelines des pages, avec les
-- notifications de mention. Additive : des tables et des types neufs, des déclencheurs, aucune colonne existante touchée.

-- CreateEnum
CREATE TYPE "page_version_origin" AS ENUM ('close', 'idle', 'manual', 'restore');

-- CreateEnum
CREATE TYPE "reference_kind" AS ENUM ('page', 'issue');

-- CreateTable
CREATE TABLE "page_version" (
    "id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "state" BYTEA NOT NULL,
    "content_json" JSONB NOT NULL,
    "contributors" UUID[] DEFAULT ARRAY[]::UUID[],
    "label" TEXT,
    "origin" "page_version_origin" NOT NULL,
    "author_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "page_comment" (
    "id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "author_id" UUID,
    "body" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "edited_at" TIMESTAMPTZ(3),
    "resolved_at" TIMESTAMPTZ(3),
    "resolved_by_id" UUID,

    CONSTRAINT "page_comment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "page_attachment" (
    "id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "uploader_id" UUID,
    "file_name" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_reference" (
    "source_kind" "reference_kind" NOT NULL,
    "source_id" UUID NOT NULL,
    "target_kind" "reference_kind" NOT NULL,
    "target_id" UUID NOT NULL,

    CONSTRAINT "content_reference_pkey" PRIMARY KEY ("source_kind","source_id","target_kind","target_id")
);

-- CreateTable
CREATE TABLE "page_search" (
    "page_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "comments" TEXT NOT NULL DEFAULT '',
    "tsv" tsvector,

    CONSTRAINT "page_search_pkey" PRIMARY KEY ("page_id")
);

-- CreateTable
CREATE TABLE "page_orphan" (
    "page_id" UUID NOT NULL,
    "since" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_orphan_pkey" PRIMARY KEY ("page_id")
);

-- CreateTable
CREATE TABLE "page_notification" (
    "id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "actor_id" UUID,
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "page_version_page_id_sequence_key" ON "page_version"("page_id", "sequence");

-- CreateIndex
CREATE INDEX "page_comment_page_id_created_at_id_idx" ON "page_comment"("page_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "page_attachment_storage_key_key" ON "page_attachment"("storage_key");

-- CreateIndex
CREATE INDEX "page_attachment_page_id_created_at_idx" ON "page_attachment"("page_id", "created_at");

-- CreateIndex
CREATE INDEX "content_reference_target_kind_target_id_idx" ON "content_reference"("target_kind", "target_id");

-- CreateIndex
CREATE INDEX "page_search_tsv_idx" ON "page_search" USING GIN ("tsv");

-- CreateIndex
CREATE INDEX "page_notification_recipient_id_created_at_id_idx" ON "page_notification"("recipient_id", "created_at", "id");

-- CreateIndex
CREATE INDEX "page_notification_recipient_id_read_at_idx" ON "page_notification"("recipient_id", "read_at");

-- CreateIndex
CREATE INDEX "page_notification_read_at_idx" ON "page_notification"("read_at");

-- AddForeignKey
ALTER TABLE "page_version" ADD CONSTRAINT "page_version_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_version" ADD CONSTRAINT "page_version_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_comment" ADD CONSTRAINT "page_comment_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_comment" ADD CONSTRAINT "page_comment_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_comment" ADD CONSTRAINT "page_comment_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_attachment" ADD CONSTRAINT "page_attachment_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_attachment" ADD CONSTRAINT "page_attachment_uploader_id_fkey" FOREIGN KEY ("uploader_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_search" ADD CONSTRAINT "page_search_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_orphan" ADD CONSTRAINT "page_orphan_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_notification" ADD CONSTRAINT "page_notification_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_notification" ADD CONSTRAINT "page_notification_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_notification" ADD CONSTRAINT "page_notification_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Les deux côtés d'une référence sont polymorphes (page ou ticket) : la disparition d'une page ou d'un ticket
-- emporte les lignes qui le citent et celles qu'il porte.
CREATE FUNCTION content_reference_delete_row() RETURNS trigger AS $$
BEGIN
    DELETE FROM "content_reference"
    WHERE (source_kind = TG_ARGV[0]::reference_kind AND source_id = OLD.id)
       OR (target_kind = TG_ARGV[0]::reference_kind AND target_id = OLD.id);
    RETURN OLD;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER page_delete_references AFTER DELETE ON "page"
    FOR EACH ROW EXECUTE FUNCTION content_reference_delete_row('page');

CREATE TRIGGER issue_delete_references AFTER DELETE ON "issue"
    FOR EACH ROW EXECUTE FUNCTION content_reference_delete_row('issue');

-- Le vecteur de recherche d'une page se recalcule dans la base à chaque écriture du texte : titre, corps, commentaires.
CREATE FUNCTION "page_search_refresh"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW."tsv" :=
        setweight(to_tsvector('jalon_french'::regconfig, NEW."title"), 'A') ||
        setweight(to_tsvector('jalon_french'::regconfig, NEW."body"), 'B') ||
        setweight(to_tsvector('jalon_french'::regconfig, NEW."comments"), 'C');
    RETURN NEW;
END
$$;

CREATE TRIGGER "page_search_refresh"
    BEFORE INSERT OR UPDATE OF "title", "body", "comments" ON "page_search"
    FOR EACH ROW EXECUTE FUNCTION "page_search_refresh"();

-- Remplissage des pages existantes, avec la même borne de longueur que l'application.
INSERT INTO "page_search" ("page_id", "title", "body")
SELECT p."id", p."title", left(p."content_text", 100000) FROM "page" p;
