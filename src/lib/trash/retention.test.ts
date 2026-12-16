import { describe, expect, it } from "vite-plus/test";
import { daysRemaining, remainingLabel, trashCutoff, TRASH_RETENTION_DAYS } from "./retention";

const now = new Date("2026-12-31T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

describe("trash retention", () => {
  it("counts the days left, rounding a started day up", () => {
    expect(daysRemaining(now, now)).toBe(TRASH_RETENTION_DAYS);
    expect(daysRemaining(daysAgo(0.5), now)).toBe(TRASH_RETENTION_DAYS);
    expect(daysRemaining(daysAgo(29.5), now)).toBe(1);
    expect(daysRemaining(daysAgo(30), now)).toBe(0);
    expect(daysRemaining(daysAgo(45), now)).toBe(0);
  });

  it("puts the cutoff one retention period back", () => {
    expect(trashCutoff(now).getTime()).toBe(daysAgo(TRASH_RETENTION_DAYS).getTime());
  });

  it("words the remaining time", () => {
    expect(remainingLabel(12)).toBe("12 days left");
    expect(remainingLabel(1)).toBe("1 day left");
    expect(remainingLabel(0)).toBe("Deleting soon");
  });
});
