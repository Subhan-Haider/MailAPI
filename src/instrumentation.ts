export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    if (process.env.NODE_ENV === "production") {
      const { assertProductionDatabase, backupProductionDatabase } = await import("@/lib/sqlite-storage.mjs");
      assertProductionDatabase();

      const { prisma } = await import("@/lib/prisma");
      try {
        await Promise.all([prisma.application.count(), prisma.apiKey.count()]);
      } catch (cause) {
        throw new Error("Mailhub could not read applications and API keys from the configured database. Check DATABASE_URL and the database migrations.", { cause });
      }

      const backupIfDue = () => {
        void backupProductionDatabase("daily").catch((error: unknown) => {
          console.error("[Mailhub Backup] Daily snapshot failed:", error);
        });
      };
      backupIfDue();
      setInterval(backupIfDue, 60 * 60 * 1000).unref();
    }

    const { ensureBootstrapped } = await import("@/lib/bootstrap");
    const { startBackgroundWorker } = await import("@/lib/queue/worker");
    await ensureBootstrapped();
    startBackgroundWorker();
  }
}
