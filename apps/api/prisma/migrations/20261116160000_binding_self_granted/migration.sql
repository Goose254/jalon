-- Marque l'accord qu'un administrateur de l'instance s'est donné lui-même sur un projet, pour que la liste des membres l'affiche.
ALTER TABLE "role_binding" ADD COLUMN "self_granted" BOOLEAN NOT NULL DEFAULT false;
