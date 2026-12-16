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
      xhr.onerror = () => reject(new Error("The network request failed."));
      xhr.onabort = () => reject(new Error("The upload was cancelled."));
      xhr.ontimeout = () => reject(new Error("The upload timed out."));
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) return resolve();
        let message =
          xhr.status === 413 ? "The file is too large." : `Upload failed (${xhr.status}).`;
        try {
          const body = JSON.parse(xhr.responseText) as { message?: unknown } | null;
          if (typeof body?.message === "string") message = body.message;
        } catch {
          message = message.trim();
        }
        reject(new Error(message));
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
  onSettled?: () => void;
  concurrency?: number;
}) {
  const concurrency = options.concurrency ?? 3;
  let entries = $state<UploadEntry[]>([]);
  const pending: { entry: UploadEntry; file: File }[] = [];
  let nextId = 1;
  let running = 0;

  function patch(id: number, changes: Partial<UploadEntry>) {
    entries = entries.map((entry) => (entry.id === id ? { ...entry, ...changes } : entry));
  }

  async function run(job: { entry: UploadEntry; file: File }) {
    const { id } = job.entry;
    patch(id, { status: "uploading" });
    try {
      await options.upload(job.file, (fraction) => patch(id, { progress: fraction }));
      patch(id, { status: "done", progress: 1 });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Upload failed.";
      patch(id, { status: "error", error: message });
    }
  }

  function pump() {
    while (running < concurrency && pending.length > 0) {
      const job = pending.shift()!;
      running++;
      void run(job).finally(() => {
        running--;
        if (pending.length > 0) pump();
        else if (running === 0) {
          try {
            options.onSettled?.();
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
        pending.push({ entry, file });
      }
      pump();
    },
    dismiss(id: number) {
      entries = entries.filter(
        (entry) => entry.id !== id || entry.status === "uploading" || entry.status === "queued",
      );
    },
    clearFinished() {
      entries = entries.filter(
        (entry) => entry.status === "queued" || entry.status === "uploading",
      );
    },
  };
}
