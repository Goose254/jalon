-- Onglet d'ouverture choisi par le projet, que la préférence `project` d'une personne suit. Additive : une colonne avec
-- défaut, un nouveau défaut de colonne et une mise à jour de données. Un compte à « Tableau » suit le projet, dont
-- l'onglet est aussi « Tableau » : l'entrée d'un projet ne change pour personne.

-- AlterTable
ALTER TABLE "project" ADD COLUMN     "entry_tab" TEXT NOT NULL DEFAULT 'board';

-- AlterTable
ALTER TABLE "user" ALTER COLUMN "project_entry_tab" SET DEFAULT 'project';

-- Les comptes restés sur le défaut d'origine suivent désormais le projet.
UPDATE "user" SET "project_entry_tab" = 'project' WHERE "project_entry_tab" = 'board';
