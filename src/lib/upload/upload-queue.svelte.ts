import { GENERIC_UPLOAD_ERROR, UploadError } from "./upload-errors.js";

export type UploadStatus = "queued" | "uploading" | "done" | "error";

export type UploadEntry = {
  id: number;
  name: string;
  status: UploadStatus;
  progress: number;
  error: string | null;
};

export type Uploader = (file: File, onProgress: (fraction: number) => void) => Promise<void>;

export function xhrUpload(url = "/api/upload"): Uploader {
  return (file, onProgress) =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(event.loaded / event.total);
      };
      xhr.onerror = () => reject(new UploadError({ kind: "network" }));
      xhr.onabort = () => reject(new UploadError({ kind: "aborted" }));
      xhr.ontimeout = () => reject(new UploadError({ kind: "timeout" }));
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) return resolve();
        reject(new UploadError({ kind: "http", status: xhr.status }));
      };
      const form = new FormData();
      form.set("file", file, file.name);
      form.set("lastModified", String(file.lastModified));
      xhr.send(form);
    });
}

export function filesFromTransfer(transfer: DataTransfer | null): File[] {
  return transfer ? [...transfer.files] : [];
}

export function hasFiles(transfer: DataTransfer | null) {
  return !!transfer && [...transfer.types].includes("Files");
}

export function createUploadQueue(options: {
  upload: Uploader;
  onSettled?: (summary: { succeeded: number; failed: number }) => void;
  onRetry?: (id: number) => void;
  onFailed?: (entry: UploadEntry, file: File) => void;
  concurrency?: number;
}) {
  const concurrency = options.concurrency ?? 3;
  let entries = $state<UploadEntry[]>([]);
  const pending: { entry: UploadEntry; file: File }[] = [];
  const retained = new Map<number, File>();
  let nextId = 1;
  let running = 0;
  let succeeded = 0;
  let failed = 0;

  function patch(id: number, changes: Partial<UploadEntry>) {
    entries = entries.map((entry) => (entry.id === id ? { ...entry, ...changes } : entry));
  }

  async function run(job: { entry: UploadEntry; file: File }) {
    const { id } = job.entry;
    patch(id, { status: "uploading" });
    try {
      await options.upload(job.file, (fraction) => patch(id, { progress: fraction }));
      patch(id, { status: "done", progress: 1 });
      succeeded++;
    } catch (error) {
      const message = error instanceof UploadError ? error.message : GENERIC_UPLOAD_ERROR;
      patch(id, { status: "error", error: message });
      failed++;
      try {
        options.onFailed?.({ ...job.entry, status: "error", error: message }, job.file);
      } catch {
        return;
      }
    }
  }

  function retry(id: number) {
    const entry = entries.find((candidate) => candidate.id === id);
    const file = retained.get(id);
    if (!entry || entry.status !== "error" || !file) return;
    options.onRetry?.(id);
    patch(id, { status: "queued", progress: 0, error: null });
    pending.push({ entry, file });
    pump();
  }

  function retryFailed() {
    for (const entry of entries.filter((candidate) => candidate.status === "error")) {
      retry(entry.id);
    }
  }

  function remove(match: (entry: UploadEntry) => boolean) {
    entries = entries.filter((entry) => {
      const finished = entry.status === "done" || entry.status === "error";
      if (!finished || !match(entry)) return true;
      retained.delete(entry.id);
      return false;
    });
  }

  function pump() {
    while (running < concurrency && pending.length > 0) {
      const job = pending.shift()!;
      running++;
      void run(job).finally(() => {
        running--;
        if (pending.length > 0) pump();
        else if (running === 0) {
          const summary = { succeeded, failed };
          succeeded = 0;
          failed = 0;
          try {
            options.onSettled?.(summary);
          } catch {
            return;
          }
        }
      });
    }
  }

  return {
    get entries() {
      return entries;
    },
    add(files: File[]) {
      for (const file of files) {
        const entry: UploadEntry = {
          id: nextId++,
          name: file.name || "pasted image",
          status: "queued",
          progress: 0,
          error: null,
        };
        entries = [...entries, entry];
        retained.set(entry.id, file);
        pending.push({ entry, file });
      }
      pump();
    },
    retry,
    retryFailed,
    dismiss(id: number) {
      remove((entry) => entry.id === id);
    },
    clearFinished() {
      remove(() => true);
    },
  };
}
