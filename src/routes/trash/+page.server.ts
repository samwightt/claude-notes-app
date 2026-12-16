import { db } from "../../lib/server/db";
import { requireUser } from "../../lib/server/authz";
import { library } from "../../lib/server/library";
import { daysRemaining } from "../../lib/trash/retention";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals }) => {
  const rows = await library(db, requireUser(locals.user).id).items.listTrashedImages();
  const now = new Date();
  return {
    images: rows.map((row) => ({
      id: row.id,
      name: row.title ?? row.originalName,
      daysLeft: daysRemaining(row.deletedAt!, now),
    })),
  };
};
