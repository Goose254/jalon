-- Profil et préférences d'une personne. Additive : des colonnes avec défaut et deux tables neuves ; rien d'existant
-- n'est modifié ni retiré. Les colonnes `email_on_assignment` et `email_on_mention` sont conservées, plus lues : leurs
-- valeurs refusées sont reportées dans `notification_preference`.

-- AlterTable
ALTER TABLE "user"
    ADD COLUMN "first_name" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "last_name" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "preferred_name" TEXT,
    ADD COLUMN "job_title" TEXT,
    ADD COLUMN "avatar_color" TEXT,
    ADD COLUMN "time_zone" TEXT,
    ADD COLUMN "date_format" TEXT,
    ADD COLUMN "theme" TEXT,
    ADD COLUMN "start_page" TEXT NOT NULL DEFAULT 'home',
    ADD COLUMN "digest_enabled" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "digest_sent_at" TIMESTAMPTZ(3);

-- Prénom et nom, une fois pour toutes : un nom d'affichage de deux mots se coupe en prénom et nom, tout autre devient
-- le prénom. Le nom d'affichage lui-même n'est pas touché.
UPDATE "user"
SET "first_name" = CASE
        WHEN btrim("display_name") ~ '^\S+\s+\S+$'
            THEN (regexp_match(btrim("display_name"), '^(\S+)\s+(\S+)$'))[1]
        ELSE left(btrim("display_name"), 80)
    END,
    "last_name" = CASE
        WHEN btrim("display_name") ~ '^\S+\s+\S+$'
            THEN (regexp_match(btrim("display_name"), '^(\S+)\s+(\S+)$'))[2]
        ELSE ''
    END;

-- AlterTable
ALTER TABLE "notification"
    ADD COLUMN "in_app" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "digest_pending" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "page_notification"
    ADD COLUMN "in_app" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "digest_pending" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "notification_preference" (
    "user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "in_app" BOOLEAN NOT NULL,
    "email" BOOLEAN NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "notification_preference_pkey" PRIMARY KEY ("user_id","kind")
);

-- CreateTable
CREATE TABLE "email_change" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "new_email" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_change_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notification_digest_pending_recipient_id_idx" ON "notification"("digest_pending", "recipient_id");

-- CreateIndex
CREATE INDEX "page_notification_digest_pending_recipient_id_idx" ON "page_notification"("digest_pending", "recipient_id");

-- CreateIndex
CREATE UNIQUE INDEX "email_change_token_hash_key" ON "email_change"("token_hash");

-- CreateIndex
CREATE INDEX "email_change_user_id_idx" ON "email_change"("user_id");

-- CreateIndex
CREATE INDEX "email_change_expires_at_idx" ON "email_change"("expires_at");

-- AddForeignKey
ALTER TABLE "notification_preference" ADD CONSTRAINT "notification_preference_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_change" ADD CONSTRAINT "email_change_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Réglages d'avant : un courriel refusé reste refusé, pour l'attribution, la mention d'un ticket et la mention d'une page.
INSERT INTO "notification_preference" ("user_id", "kind", "in_app", "email", "updated_at")
SELECT "id", 'assigned', true, false, CURRENT_TIMESTAMP FROM "user" WHERE "email_on_assignment" = false;

INSERT INTO "notification_preference" ("user_id", "kind", "in_app", "email", "updated_at")
SELECT "user"."id", names.name, true, false, CURRENT_TIMESTAMP
FROM "user", (VALUES ('mentioned'), ('page_mentioned')) AS names(name)
WHERE "email_on_mention" = false;
