import { describe, expect, it } from "vite-plus/test";
import { classifyDrop, classifyPaste, hasUriList } from "./classify.js";

function transfer(data: Record<string, string> = {}, files: File[] = []) {
  return {
    files: files as unknown as FileList,
    types: [...Object.keys(data), ...(files.length > 0 ? ["Files"] : [])],
    getData: (type: string) => data[type] ?? "",
  };
}

const image = new File(["x"], "a.png", { type: "image/png" });

describe("classifyPaste", () => {
  it("treats pasted files as images even with text alongside", () => {
    expect(classifyPaste(transfer({ "text/plain": "https://a.example" }, [image]))).toEqual({
      kind: "files",
      files: [image],
    });
  });

  it("treats a single URL as a link, from plain text or a uri-list", () => {
    expect(classifyPaste(transfer({ "text/plain": " https://a.example/x " }))).toEqual({
      kind: "url",
      url: "https://a.example/x",
    });
    expect(classifyPaste(transfer({ "text/uri-list": "https://b.example" }))).toEqual({
      kind: "url",
      url: "https://b.example",
    });
  });

  it("treats other text, including prose around a URL, as a note", () => {
    expect(classifyPaste(transfer({ "text/plain": "see https://a.example" }))).toEqual({
      kind: "text",
      text: "see https://a.example",
    });
    expect(
      classifyPaste(transfer({ "text/plain": "https://a.example https://b.example" })),
    ).toEqual({ kind: "text", text: "https://a.example https://b.example" });
  });

  it("ignores blank or missing clipboards", () => {
    expect(classifyPaste(transfer({ "text/plain": " \n " }))).toBeNull();
    expect(classifyPaste(transfer())).toBeNull();
    expect(classifyPaste(null)).toBeNull();
  });
});

describe("classifyDrop", () => {
  it("accepts files and a single dropped URL", () => {
    expect(classifyDrop(transfer({}, [image]), { allowUrl: true })).toEqual({
      kind: "files",
      files: [image],
    });
    expect(
      classifyDrop(transfer({ "text/uri-list": "https://a.example" }), { allowUrl: true }),
    ).toEqual({
      kind: "url",
      url: "https://a.example",
    });
  });

  it("flags a dropped link list it cannot save", () => {
    expect(
      classifyDrop(transfer({ "text/uri-list": "https://a.example\r\nhttps://b.example" }), {
        allowUrl: true,
      }),
    ).toEqual({
      kind: "bad-link",
    });
    expect(
      classifyDrop(transfer({ "text/uri-list": "ftp://a.example" }), { allowUrl: true }),
    ).toEqual({
      kind: "bad-link",
    });
  });

  it("ignores links when URLs are not allowed, and an empty Files drag", () => {
    const list = transfer({ "text/uri-list": "https://a.example" });
    expect(classifyDrop(list, { allowUrl: false })).toBeNull();
    const emptyFiles = { ...list, types: ["Files", "text/uri-list"] };
    expect(classifyDrop(emptyFiles, { allowUrl: false })).toBeNull();
  });

  it("ignores drags without files or links", () => {
    expect(classifyDrop(transfer({ "text/plain": "hello" }), { allowUrl: true })).toBeNull();
    expect(classifyDrop(null, { allowUrl: true })).toBeNull();
  });
});

describe("hasUriList", () => {
  it("looks for text/uri-list in the types", () => {
    expect(hasUriList(transfer({ "text/uri-list": "x" }))).toBe(true);
    expect(hasUriList(transfer({ "text/plain": "x" }))).toBe(false);
    expect(hasUriList(null)).toBe(false);
  });
});
