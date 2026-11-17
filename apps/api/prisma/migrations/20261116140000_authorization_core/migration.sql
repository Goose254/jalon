-- CreateEnum
CREATE TYPE "role_scope" AS ENUM ('instance', 'project');

-- CreateEnum
CREATE TYPE "principal_type" AS ENUM ('user', 'group');

-- CreateTable
CREATE TABLE "role" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scope" "role_scope" NOT NULL,
    "keys" TEXT[],
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "group" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "group_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "group_member" (
    "group_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "added_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_member_pkey" PRIMARY KEY ("group_id","user_id")
);

-- CreateTable
CREATE TABLE "project" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "category" TEXT,
    "lead_id" UUID,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_binding" (
    "id" UUID NOT NULL,
    "principal_type" "principal_type" NOT NULL,
    "principal_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "scope_type" "role_scope" NOT NULL,
    "scope_id" UUID,
    "granted_by_id" UUID,
    "granted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_binding_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "role_slug_key" ON "role"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "group_name_key" ON "group"("name");

-- CreateIndex
CREATE INDEX "group_member_user_id_idx" ON "group_member"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_key_key" ON "project"("key");

-- CreateIndex
CREATE INDEX "project_lead_id_idx" ON "project"("lead_id");

-- CreateIndex
CREATE INDEX "role_binding_principal_type_principal_id_idx" ON "role_binding"("principal_type", "principal_id");

-- CreateIndex
CREATE INDEX "role_binding_role_id_idx" ON "role_binding"("role_id");

-- CreateIndex
CREATE INDEX "role_binding_scope_id_idx" ON "role_binding"("scope_id");

-- CreateIndex
-- Les valeurs nulles sont égales : un accord d'instance (portée sans identifiant) ne peut pas être doublé.
CREATE UNIQUE INDEX "role_binding_grant_key" ON "role_binding"("principal_type", "principal_id", "role_id", "scope_type", "scope_id") NULLS NOT DISTINCT;

-- AddForeignKey
ALTER TABLE "group_member" ADD CONSTRAINT "group_member_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_member" ADD CONSTRAINT "group_member_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project" ADD CONSTRAINT "project_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_binding" ADD CONSTRAINT "role_binding_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_binding" ADD CONSTRAINT "role_binding_scope_id_fkey" FOREIGN KEY ("scope_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_binding" ADD CONSTRAINT "role_binding_granted_by_id_fkey" FOREIGN KEY ("granted_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Un accord d'instance n'a pas de projet ; un accord de projet en a un.
ALTER TABLE "role_binding" ADD CONSTRAINT "role_binding_scope_check" CHECK (
    (scope_type = 'instance' AND scope_id IS NULL) OR (scope_type = 'project' AND scope_id IS NOT NULL)
);

-- Le principal d'un accord n'a pas de clé étrangère (compte ou groupe) : sa disparition emporte ses accords.
CREATE FUNCTION role_binding_delete_principal() RETURNS trigger AS $$
BEGIN
    DELETE FROM "role_binding" WHERE principal_type = TG_ARGV[0]::principal_type AND principal_id = OLD.id;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER user_delete_bindings
    AFTER DELETE ON "user"
    FOR EACH ROW EXECUTE FUNCTION role_binding_delete_principal('user');

CREATE TRIGGER group_delete_bindings
    AFTER DELETE ON "group"
    FOR EACH ROW EXECUTE FUNCTION role_binding_delete_principal('group');

-- Rôles système : les clés sont définies dans le code, la colonne reste vide.
INSERT INTO "role" ("id", "slug", "name", "scope", "keys", "is_system", "updated_at") VALUES
    (gen_random_uuid(), 'instance-admin', 'Administrateur de l''instance', 'instance', '{}', true, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'project-creator', 'Créateur de projets', 'instance', '{}', true, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'project-viewer', 'Observateur', 'project', '{}', true, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'project-member', 'Membre', 'project', '{}', true, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'project-lead', 'Responsable', 'project', '{}', true, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'project-admin', 'Administrateur du projet', 'project', '{}', true, CURRENT_TIMESTAMP);

-- Chaque compte qui porte l'ancien indicateur reçoit un accord du rôle d'administrateur de l'instance.
-- La colonne `user.is_instance_admin` est conservée, plus lue ni écrite.
INSERT INTO "role_binding" ("id", "principal_type", "principal_id", "role_id", "scope_type", "scope_id", "granted_at")
SELECT gen_random_uuid(), 'user', u."id", r."id", 'instance', NULL, CURRENT_TIMESTAMP
FROM "user" u
CROSS JOIN "role" r
WHERE u."is_instance_admin" AND r."slug" = 'instance-admin'
ON CONFLICT DO NOTHING;
