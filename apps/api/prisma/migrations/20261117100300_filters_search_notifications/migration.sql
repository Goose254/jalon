-- Filtres, recherche et notifications. Additive : colonnes et tables nouvelles, aucune donnée existante modifiée.
-- La recherche s'appuie sur l'extension unaccent (livrée avec PostgreSQL, créable par le propriétaire de la base) et sur
-- une configuration `jalon_french` : racinisation française après suppression des accents.

CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE TEXT SEARCH CONFIGURATION jalon_french (COPY = french);
ALTER TEXT SEARCH CONFIGURATION jalon_french
    ALTER MAPPING FOR hword, hword_part, word WITH unaccent, french_stem;

-- CreateEnum
CREATE TYPE "notification_kind" AS ENUM ('assigned', 'mentioned', 'comment', 'status_changed');

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "email_on_assignment" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "email_on_mention" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "notification" (
    "id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "kind" "notification_kind" NOT NULL,
    "issue_id" UUID NOT NULL,
    "actor_id" UUID,
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_filter" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "project_id" UUID,
    "name" TEXT NOT NULL,
    "query" JSONB NOT NULL,
    "shared" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "saved_filter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issue_search" (
    "issue_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "comments" TEXT NOT NULL DEFAULT '',
    "tsv" tsvector,

    CONSTRAINT "issue_search_pkey" PRIMARY KEY ("issue_id")
);

-- CreateIndex
CREATE INDEX "notification_recipient_id_created_at_id_idx" ON "notification"("recipient_id", "created_at", "id");

-- CreateIndex
CREATE INDEX "notification_recipient_id_read_at_idx" ON "notification"("recipient_id", "read_at");

-- CreateIndex
CREATE INDEX "notification_read_at_idx" ON "notification"("read_at");

-- CreateIndex
CREATE INDEX "notification_issue_id_idx" ON "notification"("issue_id");

-- CreateIndex
CREATE INDEX "saved_filter_owner_id_idx" ON "saved_filter"("owner_id");

-- CreateIndex
CREATE INDEX "saved_filter_project_id_shared_idx" ON "saved_filter"("project_id", "shared");

-- CreateIndex
CREATE INDEX "issue_search_project_id_idx" ON "issue_search"("project_id");

-- CreateIndex
CREATE INDEX "issue_search_tsv_idx" ON "issue_search" USING GIN ("tsv");

-- CreateIndex
CREATE INDEX "issue_project_id_created_at_idx" ON "issue"("project_id", "created_at");

-- CreateIndex
CREATE INDEX "issue_project_id_updated_at_idx" ON "issue"("project_id", "updated_at");

-- CreateIndex
CREATE INDEX "issue_project_id_due_date_idx" ON "issue"("project_id", "due_date");

-- CreateIndex
CREATE INDEX "issue_assignee_id_updated_at_idx" ON "issue"("assignee_id", "updated_at");

-- CreateIndex
CREATE INDEX "issue_reporter_id_idx" ON "issue"("reporter_id");

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_filter" ADD CONSTRAINT "saved_filter_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_filter" ADD CONSTRAINT "saved_filter_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_search" ADD CONSTRAINT "issue_search_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Le vecteur de recherche se recalcule dans la base à chaque écriture du texte : titre, description, commentaires.
CREATE FUNCTION "issue_search_refresh"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW."tsv" :=
        setweight(to_tsvector('jalon_french'::regconfig, NEW."title"), 'A') ||
        setweight(to_tsvector('jalon_french'::regconfig, NEW."description"), 'B') ||
        setweight(to_tsvector('jalon_french'::regconfig, NEW."comments"), 'C');
    RETURN NEW;
END
$$;

CREATE TRIGGER "issue_search_refresh"
    BEFORE INSERT OR UPDATE OF "title", "description", "comments" ON "issue_search"
    FOR EACH ROW EXECUTE FUNCTION "issue_search_refresh"();

-- Texte brut d'un document riche : ses nœuds `text` et les libellés de mention, dans l'ordre du document.
CREATE FUNCTION pg_temp.jalon_plain_text(doc jsonb) RETURNS text LANGUAGE sql AS $$
    SELECT coalesce(string_agg(coalesce(node ->> 'text', node ->> 'label'), ' '), '')
    FROM jsonb_path_query(
        doc,
        'strict $.** ? (@.type() == "object" && (exists(@.text) || exists(@.label)))'
    ) AS node
$$;

-- Remplissage des tickets existants, avec la même borne de longueur que l'application.
INSERT INTO "issue_search" ("issue_id", "project_id", "title", "description", "comments")
SELECT
    i."id",
    i."project_id",
    i."title",
    left(CASE WHEN i."description" IS NULL THEN '' ELSE pg_temp.jalon_plain_text(i."description") END, 100000),
    left(
        coalesce(
            (SELECT string_agg(pg_temp.jalon_plain_text(c."body"), E'\n' ORDER BY c."created_at", c."id")
             FROM "issue_comment" c WHERE c."issue_id" = i."id"),
            ''
        ),
        100000
    )
FROM "issue" i;
