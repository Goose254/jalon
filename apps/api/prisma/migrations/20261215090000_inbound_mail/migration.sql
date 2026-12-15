-- CreateTable
CREATE TABLE "project_mail_inbox" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "token_hash" TEXT NOT NULL,
    "token_sealed" TEXT NOT NULL,
    "type_id" UUID,
    "apply_template" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "project_mail_inbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inbound_mail_message" (
    "id" UUID NOT NULL,
    "message_key" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "done_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inbound_mail_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inbound_mail_log" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sender" TEXT,
    "sender_domain" TEXT,
    "kind" TEXT,
    "project_id" UUID,
    "issue_key" TEXT,
    "issue_number" INTEGER,
    "outcome" TEXT NOT NULL,
    "reason" TEXT,

    CONSTRAINT "inbound_mail_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inbound_mail_poll" (
    "id" INTEGER NOT NULL,
    "polled_at" TIMESTAMPTZ(3) NOT NULL,
    "result" TEXT NOT NULL,
    "processed" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "inbound_mail_poll_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "project_mail_inbox_project_id_key" ON "project_mail_inbox"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_mail_inbox_token_hash_key" ON "project_mail_inbox"("token_hash");

-- CreateIndex
CREATE INDEX "project_mail_inbox_type_id_idx" ON "project_mail_inbox"("type_id");

-- CreateIndex
CREATE UNIQUE INDEX "inbound_mail_message_message_key_key" ON "inbound_mail_message"("message_key");

-- CreateIndex
CREATE INDEX "inbound_mail_message_created_at_idx" ON "inbound_mail_message"("created_at");

-- CreateIndex
CREATE INDEX "inbound_mail_log_created_at_id_idx" ON "inbound_mail_log"("created_at", "id");

-- CreateIndex
CREATE INDEX "inbound_mail_log_project_id_idx" ON "inbound_mail_log"("project_id");

-- AddForeignKey
ALTER TABLE "project_mail_inbox" ADD CONSTRAINT "project_mail_inbox_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_mail_inbox" ADD CONSTRAINT "project_mail_inbox_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "issue_type"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inbound_mail_log" ADD CONSTRAINT "inbound_mail_log_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

