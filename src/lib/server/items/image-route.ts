import { error } from "@sveltejs/kit";
import { requireUser } from "../authz";
import { db } from "../db";
import { getStorage } from "../storage";
import { serveItemImage, type ItemVariant } from "./serve";

interface ImageRouteEvent {
  params: { id: string };
  locals: App.Locals;
}

export function itemImageRoute(variant: ItemVariant, notFoundMessage?: string) {
  return async ({ params, locals }: ImageRouteEvent) => {
    const user = requireUser(locals.user);
    const response = await serveItemImage(
      { db, storage: getStorage() },
      user.id,
      params.id,
      variant,
    );
    if (!response) error(404, notFoundMessage);
    return response;
  };
}
