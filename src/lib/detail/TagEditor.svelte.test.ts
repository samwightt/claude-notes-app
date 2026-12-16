import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { defaults } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { addTagSchema } from "./tag-schemas.js";
import "../../app.css";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import TagEditor from "./TagEditor.svelte";

const form = () => defaults({ name: "" }, valibot(addTagSchema));

describe("tag editor", () => {
  it("lists the tags with a remove button each", async () => {
    render(TagEditor, {
      tags: [
        { id: "t1", name: "cats" },
        { id: "t2", name: "memes" },
      ],
      knownTags: [],
      form: form(),
    });
    await expect.element(page.getByText("cats", { exact: true })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Remove tag memes" })).toBeVisible();
  });

  it("posts to the plain actions by default and keeps a query when given one", async () => {
    const tags = [{ id: "t1", name: "cats" }];
    const plain = await render(TagEditor, { tags, knownTags: [], form: form() });
    const remove = page.getByRole("button", { name: "Remove tag cats" });
    const add = page.getByRole("button", { name: "Add", exact: true });
    const actionOf = (button: typeof add) =>
      button.element().closest("form")?.getAttribute("action");
    expect(actionOf(remove)).toBe("?/removeTag");
    expect(actionOf(add)).toBe("?/addTag");
    plain.unmount();
    render(TagEditor, { tags, knownTags: [], form: form(), query: "n=2" });
    expect(actionOf(remove)).toBe("?n=2&/removeTag");
    expect(actionOf(add)).toBe("?n=2&/addTag");
  });

  it("links each tag to the board filtered by it", async () => {
    render(TagEditor, { tags: [{ id: "t1", name: "big cats" }], knownTags: [], form: form() });
    await expect
      .element(page.getByRole("link", { name: "big cats" }))
      .toHaveAttribute("href", "/?tag=big+cats");
  });

  it("focuses the tag field with the t shortcut", async () => {
    render(TagEditor, { tags: [], knownTags: [], form: form() });
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "t", cancelable: true }));
    await expect.element(page.getByRole("combobox", { name: "Add a tag" })).toHaveFocus();
  });

  it("says so when there are no tags", async () => {
    render(TagEditor, { tags: [], knownTags: [], form: form() });
    await expect.element(page.getByText("No tags yet.")).toBeVisible();
  });

  it("suggests known tags the image does not have yet", async () => {
    const { container } = await render(TagEditor, {
      tags: [{ id: "t1", name: "Cats" }],
      knownTags: ["cats", "dogs"],
      form: form(),
    });
    const options = [...container.querySelectorAll("datalist option")].map((o) =>
      o.getAttribute("value"),
    );
    expect(options).toEqual(["dogs"]);
  });

  it("refuses a blank tag", async () => {
    render(TagEditor, { tags: [], knownTags: [], form: form() });
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent("Enter a tag");
  });

  it("renders compact chips with a small remove target that truncate long names", async () => {
    const long = "a-very-long-tag-name-".repeat(8);
    render(TagEditor, {
      tags: [
        { id: "t1", name: "cats" },
        { id: "t2", name: "dogs" },
        { id: "t3", name: long },
      ],
      knownTags: [],
      form: form(),
    });
    const cats = page.getByRole("link", { name: "cats" }).element() as HTMLElement;
    const dogs = page.getByRole("link", { name: "dogs" }).element() as HTMLElement;
    const remove = page.getByRole("button", { name: "Remove tag cats" }).element();
    const chip = cats.closest("li") as HTMLElement;
    expect(chip.getBoundingClientRect().height).toBeLessThanOrEqual(32);
    expect(remove.getBoundingClientRect().height).toBeLessThanOrEqual(32);
    expect(dogs.getBoundingClientRect().top).toBe(cats.getBoundingClientRect().top);
    const wide = page.getByRole("link", { name: long }).element() as HTMLElement;
    expect(wide.closest("li")!.getBoundingClientRect().right).toBeLessThanOrEqual(
      window.innerWidth,
    );
    expect(wide).toHaveAttribute("title", long);
  });
});
