import { describe, expect, it } from "vite-plus/test";
import { parseCsv, parseCsvRecords } from "./csv";

describe("parseCsv", () => {
  it("handles quoted commas, quotes and newlines, CRLF and a BOM", () => {
    const rows = parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n"line\none",z\r\n');
    expect(rows).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
      ["line\none", "z"],
    ]);
  });

  it("treats a quote inside an unquoted field as text", () => {
    expect(parseCsv('ab"c,d\n')).toEqual([['ab"c', "d"]]);
  });

  it("drops blank lines and keeps a last row without a newline", () => {
    expect(parseCsv("a,b\n\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

describe("parseCsvRecords", () => {
  it("keys rows by lower-cased header and pads short rows", () => {
    expect(parseCsvRecords("ID,Title\n1")).toEqual([{ id: "1", title: "" }]);
  });

  it("returns nothing for empty input", () => {
    expect(parseCsvRecords("")).toEqual([]);
  });
});
