import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import nextEnv from "@next/env";
import { assertProductionDatabase, backupProductionDatabase, productionDatabasePath, snapshotDatabase } from "../src/lib/sqlite-storage.mjs";

function checkDatabase() {
  assertProductionDatabase();
  const database = new DatabaseSync(productionDatabasePath(), { readOnly: true });
  try {
    database.prepare("SELECT id FROM Application LIMIT 1").get();
    database.prepare("SELECT id, keyHash FROM ApiKey LIMIT 1").get();
  } finally {
    database.close();
  }
}

function hasPendingMigrations(filename) {
  const database = new DatabaseSync(filename, { readOnly: true });
  try {
    const ledger = database.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = '_prisma_migrations'").get();
    if (!ledger) return true;
    const applied = new Set(database.prepare(
      "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL",
    ).all().map((row) => row.migration_name));
    return readdirSync("prisma/migrations", { withFileTypes: true })
      .some((entry) => entry.isDirectory() && !applied.has(entry.name));
  } finally {
    database.close();
  }
}

async function main() {
  nextEnv.loadEnvConfig(process.cwd());
  const [command, source, destination] = process.argv.slice(2);
  switch (command) {
    case "deploy": {
      const filename = productionDatabasePath();
      if (!statSync(filename, { throwIfNoEntry: false })?.size) {
        if (process.env.MAILHUB_INITIALIZE_DATABASE !== "true") {
          throw new Error("Database missing or empty. Reattach the existing database, or explicitly initialize a first installation.");
        }
      } else if (hasPendingMigrations(filename)) {
        await backupProductionDatabase("pre-migration");
      }

      const result = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
        stdio: "inherit",
        env: { ...process.env, DATABASE_URL: `file:${filename.split(path.sep).join("/")}` },
      });
      if (result.error) throw result.error;
      process.exitCode = result.status ?? 1;
      if (process.exitCode === 0) checkDatabase();
      break;
    }
    case "check":
      checkDatabase();
      break;
    case "backup":
      await backupProductionDatabase("manual");
      break;
    case "restore":
      if (!source || !destination || !path.isAbsolute(destination) || existsSync(destination)) {
        throw new Error("Provide a snapshot and a new absolute database destination. Existing files are preserved.");
      }
      await snapshotDatabase(path.resolve(source), destination);
      console.info("Snapshot restored to a new file. Point DATABASE_URL to it when ready to switch.");
      break;
    default:
      throw new Error("Expected a database command: deploy, check, backup, or restore.");
  }
}

main().catch((error) => {
  console.error("[Mailhub Database]", error.message);
  process.exitCode = 1;
});
