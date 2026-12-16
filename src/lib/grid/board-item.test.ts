import { describe, expect, it } from "vite-plus/test";
import { toBoardItem, type BoardRow } from "./board-item.js";

const row = (overrides: Partial<BoardRow>): BoardRow => ({
  id: "r1",
  kind: "image",
  title: null,
  body: null,
  originalName: null,
  thumbnailError: null,
  url: null,
  siteName: null,
  fetchStatus: null,
  imageKey: null,
  faviconKey: null,
  ...overrides,
});

describe("toBoardItem", () => {
  it("names an image by its title, then its file name", () => {
    expect(toBoardItem(row({ originalName: "cat.png" }))).toEqual({
      id: "r1",
      kind: "image",
      name: "cat.png",
      thumbnailFailed: false,
    });
    expect(toBoardItem(row({ thumbnailError: "bad" }))).toMatchObject({ thumbnailFailed: true });
    expect(toBoardItem(row({ title: "Cat", originalName: "cat.png" }))).toMatchObject({
      name: "Cat",
    });
    expect(toBoardItem(row({}))).toMatchObject({ name: null });
  });

  it("gives a note its name and excerpt", () => {
    expect(toBoardItem(row({ kind: "note", body: "Shopping\nmilk" }))).toMatchObject({
      kind: "note",
      name: "Shopping",
      excerpt: expect.stringContaining("milk"),
    });
    expect(toBoardItem(row({ kind: "note", title: "Custom", body: "x" }))).toMatchObject({
      name: "Custom",
      excerpt: "x",
    });
    expect(toBoardItem(row({ kind: "note", body: "Title\nrest of it" }))).toMatchObject({
      excerpt: "rest of it",
    });
  });

  it("maps a link row to a tile with its host, defaults and file flags", () => {
    expect(
      toBoardItem(
        row({
          kind: "link",
          url: "https://www.example.com/post",
          title: "A post",
          siteName: "Example",
          fetchStatus: "ready",
          imageKey: "links/r1/image.webp",
        }),
      ),
    ).toEqual({
      id: "r1",
      kind: "link",
      url: "https://www.example.com/post",
      host: "example.com",
      title: "A post",
      siteName: "Example",
      status: "ready",
      hasImage: true,
      hasFavicon: false,
    });
    expect(toBoardItem(row({ kind: "link", url: "https://a.example/" }))).toMatchObject({
      status: "pending",
      hasImage: false,
    });
  });

  it("turns a set into a group cell with its cover and count", () => {
    expect(
      toBoardItem(row({ kind: "set", title: "Trip" }), {
        count: 4,
        coverId: "c1",
        coverFailed: true,
      }),
    ).toEqual({
      id: "r1",
      kind: "set",
      name: "Trip",
      count: 4,
      coverId: "c1",
      thumbnailFailed: true,
    });
    expect(toBoardItem(row({ kind: "set" }))).toMatchObject({
      name: "Group",
      count: 0,
      coverId: null,
    });
  });
});
