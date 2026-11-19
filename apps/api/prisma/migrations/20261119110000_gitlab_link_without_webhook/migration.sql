-- Lien GitLab sans webhook : le secret du webhook devient facultatif (nul, comme l'identifiant du webhook, pour un lien
-- qui n'en a pas). Additive : aucune donnée ni colonne retirée, les liens existants gardent leur secret.

-- AlterTable
ALTER TABLE "gitlab_link" ALTER COLUMN "hook_secret_sealed" DROP NOT NULL;
