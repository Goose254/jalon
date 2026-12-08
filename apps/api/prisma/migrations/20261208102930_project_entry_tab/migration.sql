-- Onglet d'ouverture d'un projet, au compte. Additive : une colonne avec défaut ; tous les comptes ouvrent « Tableau ».

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "project_entry_tab" TEXT NOT NULL DEFAULT 'board';
