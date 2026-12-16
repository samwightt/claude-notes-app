import { setTrashed } from "../../../../lib/server/items/trash-route";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = ({ locals, params }) => setTrashed(locals, params.id, false);
