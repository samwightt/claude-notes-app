import { spawn } from "node:child_process";
import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";

const DUMP_NAME = /^magpie-(\d{8}T\d{6}Z)\.dump$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export type RunCommand = (
  command: string,
  args: string[],
) => Promise<{ code: number; stderr: string }>;

export const runCommand: RunCommand = (command, args) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, stderr }));
  });

function stamp(date: Date) {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");
}

function parseStamp(value: string) {
  const [, y, mo, d, h, mi, s] = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(value)!;
  return new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`);
}

export async function dumpDatabase({
  databaseUrl,
  dir,
  now = new Date(),
  run = runCommand,
}: {
  databaseUrl: string;
  dir: string;
  now?: Date;
  run?: RunCommand;
}) {
  const target = join(dir, "db");
  await mkdir(target, { recursive: true });
  const name = `magpie-${stamp(now)}.dump`;
  const partial = join(target, `${name}.partial`);
  try {
    const { code, stderr } = await run("pg_dump", [
      "--format=custom",
      `--file=${partial}`,
      `--dbname=${databaseUrl}`,
    ]);
    if (code !== 0) throw new Error(`pg_dump exited with ${code}: ${stderr.trim()}`);
    await rename(partial, join(target, name));
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  }
  return name;
}

export async function pruneDumps({
  dir,
  keepDays,
  now = new Date(),
}: {
  dir: string;
  keepDays: number;
  now?: Date;
}) {
  const target = join(dir, "db");
  const dumps = (await readdir(target).catch(() => []))
    .filter((name) => DUMP_NAME.test(name))
    .sort();
  const cutoff = now.getTime() - keepDays * DAY_MS;
  const expired = dumps
    .slice(0, -1)
    .filter((name) => parseStamp(DUMP_NAME.exec(name)![1]).getTime() < cutoff);
  for (const name of expired) await rm(join(target, name));
  return expired;
}
