-- Dernier passage de chaque tâche de maintenance planifiée. Additive : une table, rien n'est modifié ni retiré.

-- CreateTable
CREATE TABLE "maintenance_job_run" (
    "job" TEXT NOT NULL,
    "every_seconds" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_started_at" TIMESTAMPTZ(3),
    "last_finished_at" TIMESTAMPTZ(3),
    "last_success_at" TIMESTAMPTZ(3),
    "last_ok" BOOLEAN,
    "last_code" TEXT,
    "last_count" INTEGER NOT NULL DEFAULT 0,
    "failures" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "maintenance_job_run_pkey" PRIMARY KEY ("job")
);
