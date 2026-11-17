-- Lien avec GitLab : connexions, liens de projets, file des événements reçus, données de développement des tickets et
-- règles d'automatisation. Additive : deux types et neuf tables neufs, aucune table ni colonne existante modifiée.

-- CreateEnum
CREATE TYPE "gitlab_event_state" AS ENUM ('pending', 'processing', 'done', 'dead');

-- CreateEnum
CREATE TYPE "gitlab_automation_trigger" AS ENUM ('merge_request_opened', 'merge_request_merged', 'merge_request_closed');

-- CreateTable
CREATE TABLE "gitlab_connection" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "base_url" TEXT NOT NULL,
    "token_sealed" TEXT NOT NULL,
    "token_hint" TEXT NOT NULL,
    "token_expires_at" TIMESTAMPTZ(3),
    "scopes" JSONB,
    "bot_user_id" INTEGER NOT NULL,
    "bot_username" TEXT NOT NULL,
    "bot_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "gitlab_connection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gitlab_link" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "connection_id" UUID NOT NULL,
    "gitlab_project_id" INTEGER NOT NULL,
    "path" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "web_url" TEXT NOT NULL,
    "default_branch" TEXT,
    "hook_id" INTEGER,
    "hook_secret_sealed" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "sync_releases_in" BOOLEAN NOT NULL DEFAULT false,
    "sync_releases_out" BOOLEAN NOT NULL DEFAULT false,
    "reconciled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "gitlab_link_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gitlab_event" (
    "id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "delivery_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "state" "gitlab_event_state" NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimed_at" TIMESTAMPTZ(3),
    "last_error" TEXT,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(3),

    CONSTRAINT "gitlab_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gitlab_branch" (
    "id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "issue_numbers" INTEGER[],
    "deleted" BOOLEAN NOT NULL DEFAULT false,
    "last_push_total" INTEGER,
    "web_url" TEXT,
    "state_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "gitlab_branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gitlab_commit" (
    "id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "sha" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "author_name" TEXT NOT NULL,
    "committed_at" TIMESTAMPTZ(3) NOT NULL,
    "branch" TEXT,
    "url" TEXT,
    "issue_numbers" INTEGER[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gitlab_commit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gitlab_merge_request" (
    "id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "iid" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "source_branch" TEXT NOT NULL,
    "target_branch" TEXT NOT NULL,
    "url" TEXT,
    "issue_numbers" INTEGER[],
    "merged_at" TIMESTAMPTZ(3),
    "remote_updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "gitlab_merge_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gitlab_pipeline" (
    "id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "pipeline_id" BIGINT NOT NULL,
    "ref" TEXT NOT NULL,
    "sha" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "tag" BOOLEAN NOT NULL DEFAULT false,
    "merge_request_iid" INTEGER,
    "url" TEXT,
    "state_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "gitlab_pipeline_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gitlab_release" (
    "id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "tag_name" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT,
    "released_at" TIMESTAMPTZ(3),
    "issue_numbers" INTEGER[],
    "deleted" BOOLEAN NOT NULL DEFAULT false,
    "state_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "gitlab_release_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gitlab_automation" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "trigger" "gitlab_automation_trigger" NOT NULL,
    "target_branch_pattern" TEXT,
    "target_status_id" UUID NOT NULL,
    "from_done" BOOLEAN NOT NULL DEFAULT false,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "gitlab_automation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "gitlab_link_connection_id_idx" ON "gitlab_link"("connection_id");

-- CreateIndex
CREATE UNIQUE INDEX "gitlab_link_project_id_connection_id_gitlab_project_id_key" ON "gitlab_link"("project_id", "connection_id", "gitlab_project_id");

-- CreateIndex
CREATE INDEX "gitlab_event_state_next_attempt_at_idx" ON "gitlab_event"("state", "next_attempt_at");

-- CreateIndex
CREATE INDEX "gitlab_event_link_id_state_received_at_idx" ON "gitlab_event"("link_id", "state", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "gitlab_event_link_id_delivery_id_key" ON "gitlab_event"("link_id", "delivery_id");

-- CreateIndex
CREATE UNIQUE INDEX "gitlab_branch_link_id_name_key" ON "gitlab_branch"("link_id", "name");

-- CreateIndex
CREATE INDEX "gitlab_commit_link_id_committed_at_idx" ON "gitlab_commit"("link_id", "committed_at");

-- CreateIndex
CREATE UNIQUE INDEX "gitlab_commit_link_id_sha_key" ON "gitlab_commit"("link_id", "sha");

-- CreateIndex
CREATE UNIQUE INDEX "gitlab_merge_request_link_id_iid_key" ON "gitlab_merge_request"("link_id", "iid");

-- CreateIndex
CREATE INDEX "gitlab_pipeline_link_id_ref_state_at_idx" ON "gitlab_pipeline"("link_id", "ref", "state_at");

-- CreateIndex
CREATE INDEX "gitlab_pipeline_link_id_merge_request_iid_state_at_idx" ON "gitlab_pipeline"("link_id", "merge_request_iid", "state_at");

-- CreateIndex
CREATE UNIQUE INDEX "gitlab_pipeline_link_id_pipeline_id_key" ON "gitlab_pipeline"("link_id", "pipeline_id");

-- CreateIndex
CREATE UNIQUE INDEX "gitlab_release_link_id_tag_name_key" ON "gitlab_release"("link_id", "tag_name");

-- CreateIndex
CREATE INDEX "gitlab_automation_project_id_idx" ON "gitlab_automation"("project_id");

-- CreateIndex
CREATE INDEX "gitlab_automation_link_id_trigger_idx" ON "gitlab_automation"("link_id", "trigger");

-- AddForeignKey
ALTER TABLE "gitlab_link" ADD CONSTRAINT "gitlab_link_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gitlab_link" ADD CONSTRAINT "gitlab_link_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "gitlab_connection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gitlab_event" ADD CONSTRAINT "gitlab_event_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "gitlab_link"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gitlab_branch" ADD CONSTRAINT "gitlab_branch_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "gitlab_link"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gitlab_commit" ADD CONSTRAINT "gitlab_commit_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "gitlab_link"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gitlab_merge_request" ADD CONSTRAINT "gitlab_merge_request_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "gitlab_link"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gitlab_pipeline" ADD CONSTRAINT "gitlab_pipeline_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "gitlab_link"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gitlab_release" ADD CONSTRAINT "gitlab_release_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "gitlab_link"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gitlab_automation" ADD CONSTRAINT "gitlab_automation_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gitlab_automation" ADD CONSTRAINT "gitlab_automation_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "gitlab_link"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gitlab_automation" ADD CONSTRAINT "gitlab_automation_target_status_id_fkey" FOREIGN KEY ("target_status_id") REFERENCES "issue_status"("id") ON DELETE CASCADE ON UPDATE CASCADE;

