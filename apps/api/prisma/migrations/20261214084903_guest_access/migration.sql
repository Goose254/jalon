-- Accès invité : un troisième genre de compte, ses portées, ses partages, et les colonnes qui les accompagnent.
-- Additive : deux valeurs d'énumération, un type, deux tables neuves, cinq colonnes avec défaut ; aucune donnée
-- existante touchée. Les nouvelles valeurs d'énumération ne servent dans aucune instruction de cette migration : les
-- fonctions ci-dessous ne les comparent qu'à l'exécution, sous forme de texte.

-- CreateEnum
CREATE TYPE "guest_share_level" AS ENUM ('read', 'comment');

-- AlterEnum
ALTER TYPE "account_kind" ADD VALUE 'guest';

-- AlterEnum
ALTER TYPE "invitation_purpose" ADD VALUE 'guest';

-- AlterTable
ALTER TABLE "issue_comment" ADD COLUMN     "by_guest" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "guest_visible" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "project" ADD COLUMN     "guests_enabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "space" ADD COLUMN     "guests_enabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "guest_mail" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "guest_scope" (
    "id" UUID NOT NULL,
    "guest_id" UUID NOT NULL,
    "project_id" UUID,
    "space_id" UUID,
    "invited_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guest_scope_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guest_share" (
    "id" UUID NOT NULL,
    "guest_id" UUID NOT NULL,
    "issue_id" UUID,
    "page_id" UUID,
    "project_id" UUID,
    "space_id" UUID,
    "level" "guest_share_level" NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "expiry_recorded_at" TIMESTAMPTZ(3),

    CONSTRAINT "guest_share_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "guest_scope_project_id_idx" ON "guest_scope"("project_id");

-- CreateIndex
CREATE INDEX "guest_scope_space_id_idx" ON "guest_scope"("space_id");

-- CreateIndex
CREATE UNIQUE INDEX "guest_scope_guest_id_project_id_key" ON "guest_scope"("guest_id", "project_id");

-- CreateIndex
CREATE UNIQUE INDEX "guest_scope_guest_id_space_id_key" ON "guest_scope"("guest_id", "space_id");

-- CreateIndex
CREATE INDEX "guest_share_issue_id_idx" ON "guest_share"("issue_id");

-- CreateIndex
CREATE INDEX "guest_share_page_id_idx" ON "guest_share"("page_id");

-- CreateIndex
CREATE INDEX "guest_share_project_id_idx" ON "guest_share"("project_id");

-- CreateIndex
CREATE INDEX "guest_share_space_id_idx" ON "guest_share"("space_id");

-- CreateIndex
CREATE UNIQUE INDEX "guest_share_guest_id_issue_id_key" ON "guest_share"("guest_id", "issue_id");

-- CreateIndex
CREATE UNIQUE INDEX "guest_share_guest_id_page_id_key" ON "guest_share"("guest_id", "page_id");

-- AddForeignKey
ALTER TABLE "guest_scope" ADD CONSTRAINT "guest_scope_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_scope" ADD CONSTRAINT "guest_scope_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_scope" ADD CONSTRAINT "guest_scope_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_scope" ADD CONSTRAINT "guest_scope_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "space"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_share" ADD CONSTRAINT "guest_share_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_share" ADD CONSTRAINT "guest_share_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_share" ADD CONSTRAINT "guest_share_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_share" ADD CONSTRAINT "guest_share_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_share" ADD CONSTRAINT "guest_share_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_share" ADD CONSTRAINT "guest_share_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "space"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Un partage vise exactement un élément : un ticket dans son projet, ou une page (en lecture seule) dans son espace.
ALTER TABLE "guest_share" ADD CONSTRAINT "guest_share_one_target"
    CHECK ((issue_id IS NULL) <> (page_id IS NULL));
ALTER TABLE "guest_share" ADD CONSTRAINT "guest_share_issue_scope"
    CHECK (issue_id IS NULL OR (project_id IS NOT NULL AND space_id IS NULL));
ALTER TABLE "guest_share" ADD CONSTRAINT "guest_share_page_scope"
    CHECK (page_id IS NULL OR (space_id IS NOT NULL AND project_id IS NULL AND level = 'read'));

-- Une portée d'invité est un projet ou un espace, jamais les deux.
ALTER TABLE "guest_scope" ADD CONSTRAINT "guest_scope_one_target"
    CHECK ((project_id IS NULL) <> (space_id IS NULL));

-- Un compte invité ne tient aucun accord, n'entre dans aucun groupe, n'observe, ne porte ni ne dirige rien, ne figure
-- dans aucune liste de restriction, ne possède ni filtre ni connexion d'assistant : les services le refusent, la base
-- aussi. Une fonction par colonne lit la colonne directement ; les déclencheurs ne partent que quand elle change.
CREATE FUNCTION is_guest_account(account UUID) RETURNS boolean AS $$
    SELECT EXISTS (SELECT 1 FROM "user" WHERE id = account AND kind::text = 'guest');
$$ LANGUAGE sql STABLE;

CREATE FUNCTION refuse_guest_principal() RETURNS trigger AS $$
BEGIN
    IF is_guest_account(NEW.principal_id) THEN
        RAISE EXCEPTION 'un compte invité ne peut pas figurer dans %.principal_id', TG_TABLE_NAME
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION refuse_guest_user() RETURNS trigger AS $$
BEGIN
    IF is_guest_account(NEW.user_id) THEN
        RAISE EXCEPTION 'un compte invité ne peut pas figurer dans %.user_id', TG_TABLE_NAME
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION refuse_guest_owner() RETURNS trigger AS $$
BEGIN
    IF is_guest_account(NEW.owner_id) THEN
        RAISE EXCEPTION 'un compte invité ne peut pas figurer dans %.owner_id', TG_TABLE_NAME
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION refuse_guest_assignee() RETURNS trigger AS $$
BEGIN
    IF is_guest_account(NEW.assignee_id) THEN
        RAISE EXCEPTION 'un compte invité ne peut pas être assigné' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION refuse_guest_lead() RETURNS trigger AS $$
BEGIN
    IF is_guest_account(NEW.lead_id) THEN
        RAISE EXCEPTION 'un compte invité ne peut pas diriger un projet' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER role_binding_refuse_guest
    BEFORE INSERT OR UPDATE OF principal_type, principal_id ON "role_binding"
    FOR EACH ROW WHEN (NEW.principal_type = 'user') EXECUTE FUNCTION refuse_guest_principal();

CREATE TRIGGER page_restriction_refuse_guest
    BEFORE INSERT OR UPDATE OF principal_type, principal_id ON "page_restriction"
    FOR EACH ROW WHEN (NEW.principal_type = 'user') EXECUTE FUNCTION refuse_guest_principal();

CREATE TRIGGER group_member_refuse_guest
    BEFORE INSERT OR UPDATE OF user_id ON "group_member"
    FOR EACH ROW EXECUTE FUNCTION refuse_guest_user();

CREATE TRIGGER issue_watcher_refuse_guest
    BEFORE INSERT OR UPDATE OF user_id ON "issue_watcher"
    FOR EACH ROW EXECUTE FUNCTION refuse_guest_user();

CREATE TRIGGER oauth_connection_refuse_guest
    BEFORE INSERT OR UPDATE OF user_id ON "oauth_connection"
    FOR EACH ROW EXECUTE FUNCTION refuse_guest_user();

CREATE TRIGGER saved_filter_refuse_guest
    BEFORE INSERT OR UPDATE OF owner_id ON "saved_filter"
    FOR EACH ROW EXECUTE FUNCTION refuse_guest_owner();

CREATE TRIGGER issue_assignee_refuse_guest_insert
    BEFORE INSERT ON "issue"
    FOR EACH ROW WHEN (NEW.assignee_id IS NOT NULL) EXECUTE FUNCTION refuse_guest_assignee();

CREATE TRIGGER issue_assignee_refuse_guest_update
    BEFORE UPDATE OF assignee_id ON "issue"
    FOR EACH ROW WHEN (NEW.assignee_id IS NOT NULL AND NEW.assignee_id IS DISTINCT FROM OLD.assignee_id)
    EXECUTE FUNCTION refuse_guest_assignee();

CREATE TRIGGER project_lead_refuse_guest_insert
    BEFORE INSERT ON "project"
    FOR EACH ROW WHEN (NEW.lead_id IS NOT NULL) EXECUTE FUNCTION refuse_guest_lead();

CREATE TRIGGER project_lead_refuse_guest_update
    BEFORE UPDATE OF lead_id ON "project"
    FOR EACH ROW WHEN (NEW.lead_id IS NOT NULL AND NEW.lead_id IS DISTINCT FROM OLD.lead_id)
    EXECUTE FUNCTION refuse_guest_lead();

-- Une portée et un partage d'invité ne visent qu'un compte invité.
CREATE FUNCTION require_guest_account() RETURNS trigger AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM "user" WHERE id = NEW.guest_id AND kind::text = 'guest') THEN
        RAISE EXCEPTION '%.guest_id doit désigner un compte invité', TG_TABLE_NAME
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER guest_scope_require_guest
    BEFORE INSERT OR UPDATE OF guest_id ON "guest_scope"
    FOR EACH ROW EXECUTE FUNCTION require_guest_account();

CREATE TRIGGER guest_share_require_guest
    BEFORE INSERT OR UPDATE OF guest_id ON "guest_share"
    FOR EACH ROW EXECUTE FUNCTION require_guest_account();

-- Le genre d'un compte ne change jamais : une personne ne devient pas invitée, ni l'inverse.
CREATE FUNCTION user_kind_frozen() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'le genre d''un compte ne change pas' USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER user_kind_frozen
    BEFORE UPDATE OF kind ON "user"
    FOR EACH ROW WHEN (OLD.kind IS DISTINCT FROM NEW.kind) EXECUTE FUNCTION user_kind_frozen();
