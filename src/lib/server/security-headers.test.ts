import { describe, expect, it } from "vite-plus/test";
import { applySecurityHeaders, securityHeaders } from "./security-headers";

describe("securityHeaders", () => {
  it("always blocks sniffing and framing", () => {
    expect(securityHeaders("http://localhost:5173")).toMatchObject({
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "same-origin",
    });
  });

  it("sends HSTS only when the app is served over https", () => {
    expect(securityHeaders("http://localhost:5173")).not.toHaveProperty(
      "strict-transport-security",
    );
    expect(securityHeaders("https://magpie.example.ts.net")).toHaveProperty(
      "strict-transport-security",
      "max-age=31536000",
    );
  });
});

describe("applySecurityHeaders", () => {
  it("adds the headers to a response", () => {
    const response = applySecurityHeaders(new Response("x"), "https://magpie.example.ts.net");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("strict-transport-security")).toBe("max-age=31536000");
  });

  it("keeps a header the route already set", () => {
    const response = applySecurityHeaders(
      new Response("x", { headers: { "referrer-policy": "no-referrer" } }),
      "http://localhost:5173",
    );
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });
});
