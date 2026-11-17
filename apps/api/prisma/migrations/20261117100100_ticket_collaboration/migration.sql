-- Collaboration sur les tickets : commentaires, pièces jointes, liens et observateurs. Additive : aucune table existante n'est
-- modifiée ; les déclarants et responsables des tickets existants deviennent observateurs en fin de fichier.

-- CreateEnum
CREATE TYPE "issue_link_type" AS ENUM ('blocks', 'relates', 'duplicates');

-- CreateTable
CREATE TABLE "issue_comment" (
    "id" UUID NOT NULL,
    "issue_id" UUID NOT NULL,
    "author_id" UUID,
    "body" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "edited_at" TIMESTAMPTZ(3),

    CONSTRAINT "issue_comment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issue_attachment" (
    "id" UUID NOT NULL,
    "issue_id" UUID NOT NULL,
    "uploader_id" UUID,
    "file_name" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issue_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issue_link" (
    "id" UUID NOT NULL,
    "type" "issue_link_type" NOT NULL,
    "source_id" UUID NOT NULL,
    "target_id" UUID NOT NULL,
    "pair_key" TEXT NOT NULL,
    "creator_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issue_link_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issue_watcher" (
    "issue_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issue_watcher_pkey" PRIMARY KEY ("issue_id","user_id")
);

-- CreateIndex
CREATE INDEX "issue_comment_issue_id_created_at_id_idx" ON "issue_comment"("issue_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "issue_attachment_storage_key_key" ON "issue_attachment"("storage_key");

-- CreateIndex
CREATE INDEX "issue_attachment_issue_id_created_at_idx" ON "issue_attachment"("issue_id", "created_at");

-- CreateIndex
CREATE INDEX "issue_link_source_id_idx" ON "issue_link"("source_id");

-- CreateIndex
CREATE INDEX "issue_link_target_id_idx" ON "issue_link"("target_id");

-- CreateIndex
CREATE UNIQUE INDEX "issue_link_type_pair_key_key" ON "issue_link"("type", "pair_key");

-- CreateIndex
CREATE INDEX "issue_watcher_user_id_idx" ON "issue_watcher"("user_id");

-- AddForeignKey
ALTER TABLE "issue_comment" ADD CONSTRAINT "issue_comment_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_comment" ADD CONSTRAINT "issue_comment_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_attachment" ADD CONSTRAINT "issue_attachment_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_attachment" ADD CONSTRAINT "issue_attachment_uploader_id_fkey" FOREIGN KEY ("uploader_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_link" ADD CONSTRAINT "issue_link_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_link" ADD CONSTRAINT "issue_link_target_id_fkey" FOREIGN KEY ("target_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_link" ADD CONSTRAINT "issue_link_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_watcher" ADD CONSTRAINT "issue_watcher_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_watcher" ADD CONSTRAINT "issue_watcher_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Un lien relie deux tickets distincts.
ALTER TABLE "issue_link" ADD CONSTRAINT "issue_link_distinct_ends" CHECK ("source_id" <> "target_id");

-- Observateurs des tickets existants : le déclarant et le responsable.
INSERT INTO "issue_watcher" ("issue_id", "user_id")
SELECT "id", "reporter_id" FROM "issue" WHERE "reporter_id" IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO "issue_watcher" ("issue_id", "user_id")
SELECT "id", "assignee_id" FROM "issue" WHERE "assignee_id" IS NOT NULL
ON CONFLICT DO NOTHING;
