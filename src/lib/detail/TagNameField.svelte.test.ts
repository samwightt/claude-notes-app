import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import TagNameField from "./TagNameField.svelte";

describe("tag name field", () => {
  it("is a labelled input that offers the suggestions as a datalist", async () => {
    const { container } = await render(TagNameField, {
      value: "",
      label: "Tag name",
      suggestions: ["cats", "dogs"],
    });
    const input = page.getByRole("combobox", { name: "Tag name" });
    await expect.element(input).toHaveAttribute("placeholder", "Tag name");
    const list = container.querySelector("datalist")!;
    expect(input.element().getAttribute("list")).toBe(list.id);
    expect([...list.querySelectorAll("option")].map((o) => o.value)).toEqual(["cats", "dogs"]);
  });

  it("gives each field its own datalist and passes other attributes through", async () => {
    const { container } = await render(TagNameField, {
      value: "",
      label: "Tag name",
      suggestions: [],
      maxlength: 100,
      name: "tag",
    });
    await render(TagNameField, { value: "", label: "Other", suggestions: [] });
    const ids = [...document.querySelectorAll("datalist")].map((list) => list.id);
    expect(new Set(ids).size).toBe(2);
    const input = container.querySelector("input")!;
    expect(input.maxLength).toBe(100);
    expect(input.name).toBe("tag");
  });
});
