import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { parse } from "yaml";

type Service = {
  image?: string;
  build?: string;
  ports?: string[];
  environment?: Record<string, string>;
  healthcheck?: { test: string[] };
};

const compose = parse(readFileSync("compose.yaml", "utf8")) as {
  services: Record<string, Service>;
};
const services = Object.entries(compose.services);
const envExample = readFileSync(".env.example", "utf8");

describe("compose.yaml", () => {
  it("defines db, ocr and storage", () => {
    expect(Object.keys(compose.services).sort()).toEqual(["db", "ocr", "storage"]);
  });

  it.each(services)("%s publishes ports on 127.0.0.1 only", (_name, service) => {
    expect(service.ports?.length).toBeGreaterThan(0);
    for (const port of service.ports ?? []) {
      expect(port).toMatch(/^127\.0\.0\.1:\d+:\d+$/);
    }
  });

  it.each(services.filter(([, service]) => service.image))(
    "%s pins its image to a specific version",
    (_name, service) => {
      const tag = service.image?.split(":")[1];
      expect(tag).toBeDefined();
      expect(tag).toMatch(/^\d+\.\d+/);
      expect(tag).not.toBe("latest");
    },
  );

  it.each(services)("%s has a healthcheck", (_name, service) => {
    expect(service.healthcheck?.test.length).toBeGreaterThan(1);
  });

  it.each(services.filter(([, service]) => service.environment))(
    "%s takes credentials from .env with no default",
    (_name, service) => {
      for (const value of Object.values(service.environment ?? {})) {
        expect(value).toMatch(/^\$\{[A-Z_0-9]+:\?[^}]+\}$/);
      }
    },
  );

  it("has every referenced variable in .env.example", () => {
    const names = JSON.stringify(compose).match(/\$\{[A-Z_0-9]+:\?/g) ?? [];
    expect(names.length).toBeGreaterThan(0);
    for (const match of names) {
      const name = match.slice(2, -2);
      expect(envExample).toMatch(new RegExp(`^${name}=.+`, "m"));
    }
  });

  it("escapes runtime variables in the db healthcheck", () => {
    expect(compose.services.db.healthcheck?.test.join(" ")).toContain("$${POSTGRES_USER}");
  });

  it("keeps DATABASE_URL consistent with the Postgres variables", () => {
    const env = (name: string) => envExample.match(new RegExp(`^${name}=(.*)$`, "m"))?.[1];
    const url = new URL(env("DATABASE_URL") ?? "");
    expect(url.username).toBe(env("POSTGRES_USER"));
    expect(url.password).toBe(env("POSTGRES_PASSWORD"));
    expect(url.pathname).toBe(`/${env("POSTGRES_DB")}`);
    expect(compose.services.db.ports).toContain(`127.0.0.1:${url.port}:5432`);
  });

  it("keeps S3_ENDPOINT on the published storage port", () => {
    const endpoint = new URL(envExample.match(/^S3_ENDPOINT=(.*)$/m)?.[1] ?? "");
    expect(compose.services.storage.ports).toContain(`127.0.0.1:${endpoint.port}:9000`);
  });
});
