import { getConfig } from "../../lib/server/config";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = () => ({ passwordAuth: getConfig().auth.passwordAuth });
