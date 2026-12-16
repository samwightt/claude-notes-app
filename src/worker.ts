import { run } from "graphile-worker";
import { taskList } from "./lib/server/jobs/tasks";

const runner = await run({
  connectionString: process.env.DATABASE_URL,
  concurrency: 2,
  taskList,
});

await runner.promise;
