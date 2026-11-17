-- Documents : espaces, pages et restrictions de pages. Additive : trois tables et un type neufs, une base de
-- connaissances pour chaque projet existant, quatre rôles système. Seules contraintes relâchées : la portée d'un
-- accord peut être un espace, si bien que la clé étrangère d'un accord vers un projet laisse la place à des
-- déclencheurs qui retirent les accords d'un projet ou d'un espace supprimé.

-- CreateEnum
CREATE TYPE "page_restriction_kind" AS ENUM ('view', 'edit');

-- CreateTable
CREATE TABLE "space" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "project_id" UUID,
    "created_by_id" UUID,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "space_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "page" (
    "id" UUID NOT NULL,
    "space_id" UUID NOT NULL,
    "parent_id" UUID,
    "rank" TEXT COLLATE "C" NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "content_json" JSONB NOT NULL,
    "author_id" UUID,
    "last_editor_id" UUID,
    "archived_at" TIMESTAMPTZ(3),
    "view_restriction_root_id" UUID,
    "edit_restriction_root_id" UUID,
    "view_restrictors" UUID[] DEFAULT ARRAY[]::UUID[],
    "edit_restrictors" UUID[] DEFAULT ARRAY[]::UUID[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "page_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "page_restriction" (
    "page_id" UUID NOT NULL,
    "kind" "page_restriction_kind" NOT NULL,
    "principal_type" "principal_type" NOT NULL,
    "principal_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_restriction_pkey" PRIMARY KEY ("page_id","kind","principal_type","principal_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "space_key_key" ON "space"("key");

-- CreateIndex
CREATE UNIQUE INDEX "space_project_id_key" ON "space"("project_id");

-- CreateIndex
CREATE INDEX "page_space_id_parent_id_rank_idx" ON "page"("space_id", "parent_id", "rank");

-- CreateIndex
CREATE INDEX "page_parent_id_idx" ON "page"("parent_id");

-- CreateIndex
CREATE INDEX "page_space_id_archived_at_idx" ON "page"("space_id", "archived_at");

-- CreateIndex
CREATE INDEX "page_restriction_principal_type_principal_id_kind_idx" ON "page_restriction"("principal_type", "principal_id", "kind");

-- AddForeignKey
ALTER TABLE "space" ADD CONSTRAINT "space_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space" ADD CONSTRAINT "space_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page" ADD CONSTRAINT "page_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "space"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page" ADD CONSTRAINT "page_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page" ADD CONSTRAINT "page_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page" ADD CONSTRAINT "page_last_editor_id_fkey" FOREIGN KEY ("last_editor_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_restriction" ADD CONSTRAINT "page_restriction_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Un accord de portée espace pointe un espace, plus un projet : la clé étrangère vers "project" est remplacée par la
-- contrainte de cohérence et par des déclencheurs de suppression.
ALTER TABLE "role_binding" DROP CONSTRAINT "role_binding_scope_id_fkey";

ALTER TABLE "role_binding" DROP CONSTRAINT "role_binding_scope_check";
ALTER TABLE "role_binding" ADD CONSTRAINT "role_binding_scope_check" CHECK (
    (scope_type = 'instance' AND scope_id IS NULL) OR (scope_type IN ('project', 'space') AND scope_id IS NOT NULL)
);

CREATE FUNCTION role_binding_delete_scope() RETURNS trigger AS $$
BEGIN
    DELETE FROM "role_binding" WHERE scope_type = TG_ARGV[0]::role_scope AND scope_id = OLD.id;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER project_delete_bindings
    AFTER DELETE ON "project"
    FOR EACH ROW EXECUTE FUNCTION role_binding_delete_scope('project');

CREATE TRIGGER space_delete_bindings
    AFTER DELETE ON "space"
    FOR EACH ROW EXECUTE FUNCTION role_binding_delete_scope('space');

-- Le principal d'une restriction n'a pas de clé étrangère (compte ou groupe) : sa disparition emporte ses lignes.
CREATE FUNCTION page_restriction_delete_principal() RETURNS trigger AS $$
BEGIN
    DELETE FROM "page_restriction" WHERE principal_type = TG_ARGV[0]::principal_type AND principal_id = OLD.id;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER user_delete_page_restrictions
    AFTER DELETE ON "user"
    FOR EACH ROW EXECUTE FUNCTION page_restriction_delete_principal('user');

CREATE TRIGGER group_delete_page_restrictions
    AFTER DELETE ON "group"
    FOR EACH ROW EXECUTE FUNCTION page_restriction_delete_principal('group');

-- Rôles système : les clés sont définies dans le code, la colonne reste vide.
INSERT INTO "role" ("id", "slug", "name", "scope", "keys", "is_system", "updated_at") VALUES
    (gen_random_uuid(), 'space-creator', 'Créateur d''espaces', 'instance', '{}', true, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'space-viewer', 'Lecteur d''espace', 'space', '{}', true, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'space-member', 'Membre d''espace', 'space', '{}', true, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'space-admin', 'Administrateur d''espace', 'space', '{}', true, CURRENT_TIMESTAMP);

-- La base de connaissances de chaque projet existant : même clé, même nom, archivée avec le projet.
INSERT INTO "space" ("id", "key", "name", "description", "project_id", "archived_at", "created_at", "updated_at")
SELECT gen_random_uuid(), p."key", p."name", '', p."id", p."archived_at", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "project" p;
