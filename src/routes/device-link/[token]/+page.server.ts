import { db } from "../../../lib/server/db";
import { peekDeviceLink } from "../../../lib/server/auth/device-links";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, setHeaders }) => {
  setHeaders({ "referrer-policy": "no-referrer", "cache-control": "no-store" });
  return { token: params.token, usable: await peekDeviceLink(db, params.token) };
};
