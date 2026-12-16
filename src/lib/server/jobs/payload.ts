import * as v from "valibot";

export const jobPayload = v.object({ itemId: v.string(), userId: v.string() });

export type JobPayload = v.InferOutput<typeof jobPayload>;
