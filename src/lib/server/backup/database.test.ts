import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { dumpDatabase, pruneDumps, runCommand, type RunCommand } from "./database";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "backup-"));
});

afterEach(() => rm(dir, { recursive: true, force: true }));

const fakeDump: RunCommand = async (_command, args) => {
  const file = args.find((a) => a.startsWith("--file="))!.slice("--file=".length);
  await writeFile(file, "dump");
  return { code: 0, stderr: "" };
};

describe("dumpDatabase", () => {
  it("writes a timestamped custom-format dump atomically", async () => {
    const seen: string[][] = [];
    const name = await dumpDatabase({
      databaseUrl: "postgres://u:p@db/magpie",
      dir,
      now: new Date("2026-03-04T05:06:07Z"),
      run: async (command, args) => {
        seen.push([command, ...args]);
        return fakeDump(command, args);
      },
    });
    expect(name).toBe("magpie-20260304T050607Z.dump");
    expect(await readdir(join(dir, "db"))).toEqual([name]);
    expect(seen[0].slice(0, 2)).toEqual(["pg_dump", "--format=custom"]);
    expect(seen[0]).toContain("--dbname=postgres://u:p@db/magpie");
  });

  it("fails with pg_dump's message and leaves no partial file", async () => {
    await expect(
      dumpDatabase({
        databaseUrl: "postgres://x",
        dir,
        run: async (_c, args) => {
          await writeFile(args.find((a) => a.startsWith("--file="))!.slice(7), "half");
          return { code: 1, stderr: "connection refused\n" };
        },
      }),
    ).rejects.toThrow("pg_dump exited with 1: connection refused");
    expect(await readdir(join(dir, "db"))).toEqual([]);
  });
});

describe("pruneDumps", () => {
  async function seed(names: string[]) {
    await mkdir(join(dir, "db"), { recursive: true });
    for (const name of names) await writeFile(join(dir, "db", name), "x");
  }

  it("removes dumps older than the retention but keeps newer ones and other files", async () => {
    await seed([
      "magpie-20260101T000000Z.dump",
      "magpie-20260120T000000Z.dump",
      "magpie-20260125T000000Z.dump",
      "notes.txt",
    ]);
    const removed = await pruneDumps({ dir, keepDays: 10, now: new Date("2026-01-26T00:00:00Z") });
    expect(removed).toEqual(["magpie-20260101T000000Z.dump"]);
    expect((await readdir(join(dir, "db"))).sort()).toEqual([
      "magpie-20260120T000000Z.dump",
      "magpie-20260125T000000Z.dump",
      "notes.txt",
    ]);
  });

  it("always keeps the newest dump, even when every dump is old", async () => {
    await seed(["magpie-20250101T000000Z.dump", "magpie-20250102T000000Z.dump"]);
    const removed = await pruneDumps({ dir, keepDays: 1, now: new Date("2026-01-01T00:00:00Z") });
    expect(removed).toEqual(["magpie-20250101T000000Z.dump"]);
  });

  it("does nothing when there is no backup directory yet", async () => {
    expect(await pruneDumps({ dir, keepDays: 1 })).toEqual([]);
  });
});

describe("runCommand", () => {
  it("returns the exit code and stderr", async () => {
    const result = await runCommand(process.execPath, [
      "-e",
      "console.error('bad'); process.exit(3)",
    ]);
    expect(result).toEqual({ code: 3, stderr: "bad\n" });
  });
});
