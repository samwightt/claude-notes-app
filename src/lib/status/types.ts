export const retryKinds = ["thumbnail", "ocr", "link", "hash"] as const;
export type RetryKind = (typeof retryKinds)[number];

export const retryKindLabels = {
  thumbnail: "Thumbnail",
  ocr: "Text recognition",
  link: "Link fetch",
  hash: "Duplicate hashing",
} as const satisfies Record<RetryKind, string>;

export interface TaskCounts {
  task: string;
  label: string;
  queued: number;
  running: number;
  failed: number;
  exhausted: number;
}

export interface SweepRun {
  task: string;
  label: string;
  ranAt: string | null;
  ok: boolean | null;
  summary: string | null;
  error: string | null;
}

export interface FailedItem {
  itemId: string;
  kind: RetryKind;
  name: string | null;
  error: string;
  at: string | null;
}
