-- Préférences d'affichage : taille du texte, densité et raccourcis clavier, au compte.
-- Additive : trois colonnes facultatives ; nul veut dire « le choix local du navigateur ».

-- AlterTable
ALTER TABLE "user"
    ADD COLUMN "font_scale" TEXT,
    ADD COLUMN "density" TEXT,
    ADD COLUMN "shortcuts_enabled" BOOLEAN;
