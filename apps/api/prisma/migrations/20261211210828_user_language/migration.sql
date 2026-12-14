-- Langue de chaque compte. Additive : une colonne avec défaut, les comptes existants gardent le français.

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "language" TEXT NOT NULL DEFAULT 'fr';
