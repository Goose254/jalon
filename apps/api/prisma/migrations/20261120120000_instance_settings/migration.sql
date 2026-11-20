-- Réglages de l'instance modifiables depuis l'interface. Additive : une table nouvelle, aucune donnée retirée.

-- CreateTable
CREATE TABLE "instance_setting" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB,
    "sealed" TEXT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by_id" UUID,

    CONSTRAINT "instance_setting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "instance_setting_key_key" ON "instance_setting"("key");

-- Une instance qui a déjà un administrateur actif est installée : l'installation ne doit jamais se rouvrir.
INSERT INTO "instance_setting" ("id", "key", "value")
SELECT gen_random_uuid(), 'setup.completedAt', to_jsonb(CURRENT_TIMESTAMP)
WHERE EXISTS (
  SELECT 1 FROM "user" u
  WHERE u."status" = 'active' AND u."kind" = 'person' AND EXISTS (
    SELECT 1 FROM "role_binding" b JOIN "role" r ON r."id" = b."role_id"
    WHERE r."slug" = 'instance-admin' AND b."scope_type" = 'instance'
      AND ((b."principal_type" = 'user' AND b."principal_id" = u."id")
        OR (b."principal_type" = 'group' AND b."principal_id" IN (
          SELECT m."group_id" FROM "group_member" m WHERE m."user_id" = u."id")))
  )
);
