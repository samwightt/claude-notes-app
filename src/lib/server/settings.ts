import { eq } from "drizzle-orm";
import { DEFAULT_THEME, type Theme } from "../theme";
import type { Database } from "./db/types";
import { userSettings } from "./db/schema";

export async function getTheme(db: Database, userId: string): Promise<Theme> {
  const [row] = await db
    .select({ theme: userSettings.theme })
    .from(userSettings)
    .where(eq(userSettings.userId, userId));
  return row?.theme ?? DEFAULT_THEME;
}

export async function setTheme(db: Database, userId: string, theme: Theme) {
  await db
    .insert(userSettings)
    .values({ userId, theme })
    .onConflictDoUpdate({ target: userSettings.userId, set: { theme } });
}
