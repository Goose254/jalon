-- Source d'une notification : la demande de fusion qui a déplacé le ticket. Additive : une colonne nullable.

-- AlterTable
ALTER TABLE "notification" ADD COLUMN "source" JSONB;
