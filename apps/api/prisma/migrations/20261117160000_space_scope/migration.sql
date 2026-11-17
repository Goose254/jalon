-- Portée d'accord pour les espaces documentaires. Additive : une valeur de plus dans l'énumération, seule dans sa
-- migration parce qu'une valeur neuve ne peut pas servir dans la transaction qui l'ajoute.

-- AlterEnum
ALTER TYPE "role_scope" ADD VALUE 'space';
