import { randomUUID } from "node:crypto";
import { chmodSync, constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { backup, DatabaseSync } from "node:sqlite";

export function productionDatabasePath() {
  const url = (process.env.DATABASE_URL || "").trim().replace(/^["']|["']$/g, "");
  const filename = url.slice("file:".length);
  if (!url.startsWith("file:") || !path.isAbsolute(filename) || /[?#%]/.test(filename)) {
    throw new Error("DATABASE_URL must point to an absolute SQLite file on persistent storage.");
  }

  const database = existsSync(filename)
    ? realpathSync(filename)
    : path.join(realpathSync(path.dirname(filename)), path.basename(filename));
  const relative = path.relative(realpathSync(process.cwd()), database);
  const outsideCheckout = path.isAbsolute(relative) || relative.startsWith(`..${path.sep}`);
  const mountedData = process.platform === "linux" && path.dirname(database) === "/app/data" &&
    readFileSync("/proc/self/mountinfo", "utf8").split("\n").some((line) => line.split(" ")[4] === "/app/data");
  if (!outsideCheckout && !mountedData) {
    throw new Error("Keep the production database outside the application checkout or on the Docker /app/data mount.");
  }
  return database;
}

export function assertProductionDatabase() {
  const database = statSync(productionDatabasePath(), { throwIfNoEntry: false });
  if (!database?.isFile() || database.size === 0) {
    throw new Error("The configured Mailhub database is missing or empty. Reattach the existing database before starting Mailhub.");
  }
}

export async function snapshotDatabase(source, destination) {
  const staging = mkdtempSync(path.join(path.dirname(destination), ".mailhub-snapshot-"));
  const staged = path.join(staging, "snapshot.db");
  try {
    const database = new DatabaseSync(source, { readOnly: true });
    try {
      await backup(database, staged);
    } finally {
      database.close();
    }

    const snapshot = new DatabaseSync(staged);
    try {
      const journal = snapshot.prepare("PRAGMA journal_mode = DELETE").get();
      if (journal?.journal_mode !== "delete") {
        throw new Error("SQLite snapshot could not be converted to a standalone file.");
      }
      if (snapshot.prepare("PRAGMA quick_check").get()?.quick_check !== "ok") {
        throw new Error("SQLite snapshot integrity check failed.");
      }
    } finally {
      snapshot.close();
    }
    chmodSync(staged, 0o600);
    copyFileSync(staged, destination, constants.COPYFILE_EXCL);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

export async function backupProductionDatabase(reason) {
  const database = productionDatabasePath();
  const directory = path.join(path.dirname(database), "backups");
  mkdirSync(directory, { mode: 0o700, recursive: true });
  const base = path.basename(database);
  const stamp = new Date().toISOString().slice(0, 10);
  const label = reason === "daily" ? stamp : `${reason}-${stamp}-${randomUUID()}`;
  const destination = path.join(directory, `${base}.${label}.sqlite`);
  if (reason === "daily" && existsSync(destination)) return;

  try {
    await snapshotDatabase(database, destination);
  } catch (error) {
    if (reason === "daily" && error?.code === "EEXIST") return;
    throw error;
  }
  console.info(`[Mailhub Backup] Created ${path.basename(destination)}`);
}
