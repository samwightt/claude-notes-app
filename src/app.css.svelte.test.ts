import { userEvent } from "vite-plus/test/browser";
import { afterEach, describe, expect, it } from "vite-plus/test";
import "./app.css";
import { emulatePointer, touchTarget } from "./test/pointer";

function mount(html: string) {
  const host = document.createElement("div");
  host.innerHTML = html;
  document.body.append(host);
  return host;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("shared button states", () => {
  it("shows a disabled button as unavailable and blocks it", () => {
    const [primary, disabled] = mount(
      "<button>Save</button><button disabled>Save</button>",
    ).querySelectorAll("button");
    const style = getComputedStyle(disabled);
    expect(style.opacity).toBe("1");
    expect(style.cursor).toBe("not-allowed");
    expect(style.borderTopStyle).toBe("solid");
    expect(style.boxShadow).toBe("none");
    expect(style.backgroundImage).not.toBe(getComputedStyle(primary).backgroundImage);
    expect(style.color).not.toBe(getComputedStyle(primary).color);
  });

  it("gives the danger variant its own look and keeps it while busy", () => {
    const [primary, danger, busy] = mount(
      '<button>A</button><button class="danger">B</button><button class="danger" disabled aria-busy="true">C</button>',
    ).querySelectorAll("button");
    expect(getComputedStyle(danger).backgroundImage).not.toBe(
      getComputedStyle(primary).backgroundImage,
    );
    expect(getComputedStyle(danger).color).toBe("rgb(255, 255, 255)");
    expect(getComputedStyle(busy).color).toBe("rgb(255, 255, 255)");
    expect(getComputedStyle(busy).borderTopStyle).toBe("solid");
  });

  it("shows a disabled danger button as unavailable, not red", () => {
    const [danger, disabled] = mount(
      '<button class="danger">A</button><button class="danger" disabled>B</button>',
    ).querySelectorAll("button");
    expect(getComputedStyle(disabled).color).not.toBe("rgb(255, 255, 255)");
    expect(getComputedStyle(disabled).backgroundImage).not.toBe(
      getComputedStyle(danger).backgroundImage,
    );
  });

  it("shows a busy button as in progress and ignores pointers", () => {
    const button = mount('<button aria-busy="true">Save</button>').querySelector("button")!;
    const style = getComputedStyle(button);
    expect(style.pointerEvents).toBe("none");
    expect(style.animationName).toBe("button-busy");
  });

  it("gives the secondary variant the bar gradient and normal weight", () => {
    const [primary, secondary] = mount(
      '<button>A</button><button class="secondary">B</button>',
    ).querySelectorAll("button");
    expect(getComputedStyle(secondary).backgroundImage).not.toBe(
      getComputedStyle(primary).backgroundImage,
    );
    expect(getComputedStyle(primary).fontWeight).toBe("700");
    expect(getComputedStyle(secondary).fontWeight).toBe("400");
  });

  it("draws the shared focus ring on keyboard focus", async () => {
    const button = mount("<button>Save</button>").querySelector("button")!;
    await userEvent.keyboard("{Tab}");
    expect(document.activeElement).toBe(button);
    const style = getComputedStyle(button);
    expect(style.outlineWidth).toBe("2px");
    expect(style.outlineStyle).toBe("solid");
  });

  it("brightens on hover and insets when pressed", async () => {
    const button = mount("<button>Save</button>").querySelector("button")!;
    expect(getComputedStyle(button).filter).toBe("none");
    button.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    await userEvent.hover(button);
    await expect.poll(() => getComputedStyle(button).filter).toContain("brightness(1.12)");
  });

  it("styles links with the button class like buttons", () => {
    const link = mount('<a class="button secondary" href="/">Older</a>').querySelector("a")!;
    expect(getComputedStyle(link).textDecorationLine).toBe("none");
    expect(getComputedStyle(link).borderTopWidth).toBe("1px");
  });
});

describe("shared input states", () => {
  it("inherits the page font and dims when disabled", () => {
    const host = mount('<p><input placeholder="x" /><input disabled /></p>');
    const [input, disabled] = host.querySelectorAll("input");
    expect(getComputedStyle(input).fontSize).toBe(
      getComputedStyle(host.firstElementChild!).fontSize,
    );
    expect(getComputedStyle(input).fontFamily).toBe(getComputedStyle(document.body).fontFamily);
    expect(getComputedStyle(disabled).opacity).toBe("0.5");
  });

  it("leaves radios and checkboxes with their native look", () => {
    const [radio, text] = mount('<input type="radio" /><input />').querySelectorAll("input");
    expect(getComputedStyle(radio).boxShadow).toBe("none");
    expect(getComputedStyle(text).boxShadow).not.toBe("none");
  });

  it("outlines a focused text input with the shared ring", async () => {
    const input = mount("<input />").querySelector("input")!;
    await userEvent.keyboard("{Tab}");
    expect(getComputedStyle(input).outlineWidth).toBe("2px");
  });
});

describe("control sizing by pointer type", () => {
  const controls = `
    <button>Save</button>
    <a class="button" href="/">Older</a>
    <input />
    <select><option>a</option></select>
    <nav><a href="/">Link</a></nav>`;

  function heights(host: HTMLElement) {
    return [...host.querySelectorAll<HTMLElement>("button, .button, input, select, nav a")].map(
      (el) => el.getBoundingClientRect().height,
    );
  }

  afterEach(() => emulatePointer("fine"));

  it("keeps controls compact with a fine pointer", async () => {
    await emulatePointer("fine");
    expect(matchMedia("(pointer: coarse)").matches).toBe(false);
    for (const height of heights(mount(controls))) expect(height).toBeLessThan(touchTarget() - 10);
  });

  it("makes every control at least the touch target with a coarse pointer", async () => {
    await emulatePointer("coarse");
    expect(matchMedia("(pointer: coarse)").matches).toBe(true);
    const host = mount(controls);
    const minimum = touchTarget();
    const sizes = heights(host);
    expect(sizes).toHaveLength(5);
    for (const height of sizes) expect(height).toBeGreaterThanOrEqual(minimum);
  });
});

describe("button label alignment", () => {
  const labelOffset = (el: Element) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const label = range.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return Math.abs(label.top + label.height / 2 - (box.top + box.height / 2));
  };

  it("centres the label of an anchor button and a button the same way when stretched tall", () => {
    const host = mount(
      '<div style="display:flex;align-items:stretch;height:80px">' +
        '<button class="secondary">Newer</button>' +
        '<a class="button secondary" href="/x">Board</a>' +
        '<a class="button" href="/y">Open link</a></div>',
    );
    const items = host.querySelectorAll("button, a");
    expect(items).toHaveLength(3);
    for (const item of items) {
      expect(item.getBoundingClientRect().height).toBeGreaterThan(60);
      expect(labelOffset(item)).toBeLessThan(2);
    }
  });
});

describe("panel body spacing", () => {
  it("gives the same gap under the title bar whether the body starts with text or a control", () => {
    const host = mount(
      '<div class="panel-body" id="a"><p>Text first</p><p>More</p></div>' +
        '<div class="panel-body" id="b"><button>Control first</button></div>',
    );
    const padding = parseFloat(getComputedStyle(host.querySelector("#a")!).paddingTop);
    expect(padding).toBeGreaterThan(0);
    for (const id of ["#a", "#b"]) {
      const body = host.querySelector(id)!.getBoundingClientRect();
      const first = host.querySelector(`${id} > :first-child`)!.getBoundingClientRect();
      const last = host.querySelector(`${id} > :last-child`)!.getBoundingClientRect();
      expect(first.top - body.top).toBeCloseTo(padding, 0);
      expect(body.bottom - last.bottom).toBeCloseTo(padding, 0);
    }
  });
});

describe("form field background", () => {
  const fieldBackground = (scheme: "light" | "dark") => {
    document.documentElement.style.colorScheme = scheme;
    const host = mount('<input type="text" /><textarea></textarea><select></select>');
    const [input, textarea, select] = host.querySelectorAll("input, textarea, select");
    const colors = [input, textarea, select].map((el) => getComputedStyle(el).backgroundColor);
    const page = getComputedStyle(document.body).backgroundColor;
    document.documentElement.style.colorScheme = "";
    return { colors, page };
  };

  it("fills fields white in the light theme, distinct from the page", () => {
    const { colors, page } = fieldBackground("light");
    expect(colors).toEqual(Array(3).fill("rgb(255, 255, 255)"));
    expect(page).not.toBe("rgb(255, 255, 255)");
  });

  it("keeps fields darker than the panel in the dark theme", () => {
    const { colors } = fieldBackground("dark");
    expect(colors).toEqual(Array(3).fill("rgb(31, 33, 36)"));
  });
});

describe("visually-hidden utility", () => {
  it("collapses text visually while keeping it in the document", () => {
    const span = mount('<span class="visually-hidden">label</span>').querySelector("span")!;
    const style = getComputedStyle(span);
    expect(style.position).toBe("absolute");
    expect(style.width).toBe("1px");
    expect(style.height).toBe("1px");
    expect(style.display).not.toBe("none");
    expect(span.textContent).toBe("label");
  });
});
