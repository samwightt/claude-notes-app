import { error } from "@sveltejs/kit";
import { requireUser } from "../authz";
import { db } from "../db";
import { getStorage } from "../storage";
import { serveItemImage, serveLinkImage, type ItemVariant, type LinkVariant } from "./serve";

interface ImageRouteEvent {
  params: { id: string };
  locals: App.Locals;
}

const isLinkVariant = (variant: ItemVariant | LinkVariant): variant is LinkVariant =>
  variant === "preview" || variant === "favicon";

export function itemImageRoute(variant: ItemVariant | LinkVariant, notFoundMessage?: string) {
  return async ({ params, locals }: ImageRouteEvent) => {
    const user = requireUser(locals.user);
    const deps = { db, storage: getStorage() };
    const response = isLinkVariant(variant)
      ? await serveLinkImage(deps, user.id, params.id, variant)
      : await serveItemImage(deps, user.id, params.id, variant);
    if (!response) error(404, notFoundMessage);
    return response;
  };
}
