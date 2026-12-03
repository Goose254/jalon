-- Avatars : une sorte, un nom d'image intégrée et une version sur le compte, et une table pour l'image déposée.
-- Additive : colonnes avec défaut et table neuve ; rien d'existant n'est modifié ni retiré.

-- CreateEnum
CREATE TYPE "avatar_kind" AS ENUM ('initials', 'preset', 'image');

-- AlterTable
ALTER TABLE "user"
    ADD COLUMN "avatar_kind" "avatar_kind" NOT NULL DEFAULT 'initials',
    ADD COLUMN "avatar_preset" TEXT,
    ADD COLUMN "avatar_version" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "user_avatar_image" (
    "user_id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_avatar_image_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_avatar_image_storage_key_key" ON "user_avatar_image"("storage_key");

-- AddForeignKey
ALTER TABLE "user_avatar_image" ADD CONSTRAINT "user_avatar_image_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
