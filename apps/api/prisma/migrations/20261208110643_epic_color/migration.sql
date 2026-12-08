-- Couleur d'un epic, nom de la palette partagée. Additive : une colonne nullable ; aucun epic n'a de couleur.

-- AlterTable
ALTER TABLE "issue" ADD COLUMN     "epic_color" TEXT;
