import { describe, expect, it } from "vite-plus/test";
import { parseCards } from "./mymind-cards";

describe("parseCards", () => {
  it("maps the columns, joining text and note and splitting tags", () => {
    const [card] = parseCards(
      'id,title,url,content,note,tags,created\nc1,Hello,https://a.test/,Body,Mine,"x, y",2024-03-01T10:00:00Z',
    );
    expect(card).toMatchObject({
      id: "c1",
      title: "Hello",
      url: "https://a.test/",
      text: "Body\n\nMine",
      tags: ["x", "y"],
    });
    expect(card.created?.toISOString()).toBe("2024-03-01T10:00:00.000Z");
  });

  it("accepts epoch seconds, ignores bad dates and invents an id when missing", () => {
    const cards = parseCards("title,created\nA,1700000000\nB,not a date");
    expect(cards[0].created?.getTime()).toBe(1700000000000);
    expect(cards[1].created).toBeNull();
    expect(cards[0].id).toBe("row-1");
  });
});
