import { sql } from "drizzle-orm";
import type { Database } from "../db/types";

export interface UserJobCounts {
  task: string;
  queued: number;
  running: number;
  failed: number;
  exhausted: number;
}

export interface ExhaustedJob {
  itemId: string;
  error: string | null;
  at: string | Date | null;
}

type Rows<T> = { rows: T[] };

function rowsOf<T>(db: Database, query: ReturnType<typeof sql>) {
  const run = db.execute.bind(db) as (query: ReturnType<typeof sql>) => Promise<Rows<T>>;
  return run(query).then((result) => result.rows);
}

export function countUserJobs(db: Database, userId: string) {
  return rowsOf<UserJobCounts>(
    db,
    sql`
    select t.identifier as task,
      count(*) filter (where j.locked_at is null and j.attempts < j.max_attempts and j.last_error is null)::int as queued,
      count(*) filter (where j.locked_at is not null)::int as running,
      count(*) filter (where j.locked_at is null and j.attempts < j.max_attempts and j.last_error is not null)::int as failed,
      count(*) filter (where j.locked_at is null and j.attempts >= j.max_attempts)::int as exhausted
    from graphile_worker._private_jobs j
    join graphile_worker._private_tasks t on t.id = j.task_id
    where j.payload->>'userId' = ${userId}
    group by t.identifier`,
  );
}

export function exhaustedUserJobs(db: Database, task: string, userId: string) {
  return rowsOf<ExhaustedJob>(
    db,
    sql`
    select j.payload->>'itemId' as "itemId", j.last_error as error, j.updated_at as at
    from graphile_worker._private_jobs j
    join graphile_worker._private_tasks t on t.id = j.task_id
    where t.identifier = ${task} and j.payload->>'userId' = ${userId}
      and j.locked_at is null and j.attempts >= j.max_attempts`,
  );
}

export async function workerTablesExist(db: Database) {
  const [row] = await rowsOf<{ ready: boolean }>(
    db,
    sql`select to_regclass('graphile_worker._private_jobs') is not null as ready`,
  );
  return row?.ready ?? false;
}
