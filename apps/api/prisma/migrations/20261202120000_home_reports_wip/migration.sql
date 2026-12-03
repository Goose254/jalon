-- Accueil, rapports et limites d'en-cours. Additive : deux colonnes avec valeur par défaut, un index et deux tables.

-- CreateEnum
CREATE TYPE "recent_view_kind" AS ENUM ('issue', 'page');

-- AlterTable
ALTER TABLE "issue_status" ADD COLUMN "wip_limit" INTEGER;

-- AlterTable
ALTER TABLE "project" ADD COLUMN "wip_limits_blocking" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "recent_view" (
    "user_id" UUID NOT NULL,
    "kind" "recent_view_kind" NOT NULL,
    "target_id" UUID NOT NULL,
    "viewed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recent_view_pkey" PRIMARY KEY ("user_id","kind","target_id")
);

-- CreateTable
CREATE TABLE "home_visit" (
    "user_id" UUID NOT NULL,
    "last_visit_at" TIMESTAMPTZ(3),
    "current_visit_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "home_visit_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE INDEX "issue_change_field_created_at_idx" ON "issue_change"("field", "created_at");

-- CreateIndex
CREATE INDEX "recent_view_user_id_viewed_at_idx" ON "recent_view"("user_id", "viewed_at");

-- AddForeignKey
ALTER TABLE "recent_view" ADD CONSTRAINT "recent_view_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "home_visit" ADD CONSTRAINT "home_visit_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
