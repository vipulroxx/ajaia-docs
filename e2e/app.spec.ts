import { expect, test, type Browser, type Page } from "@playwright/test";

const editor = (page: Page) => page.getByRole("textbox", { name: "Document content" });
const saved = (page: Page) => expect(page.getByRole("status")).toHaveText("Saved");

async function signIn(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/");
  await page.getByRole("button", { name }).click();
  await expect(page.getByRole("heading", { name: "My documents" })).toBeVisible();
  return page;
}

async function newDocument(page: Page, title: string) {
  await page.getByRole("button", { name: "New document" }).click();
  await page.getByRole("textbox", { name: "Document title" }).fill(title);
  await page.keyboard.press("Enter");
  await expect(page).toHaveTitle(`${title} - Ajaia Docs`);
}

async function share(page: Page, email: string, access: string) {
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Email").fill(email);
  await dialog.locator("form").getByRole("combobox", { name: /^Access/ }).selectOption(access);
  await dialog.getByRole("button", { name: "Share", exact: true }).click();
  await expect(dialog.getByText(email)).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
}

test("formatting survives a reload", async ({ browser }) => {
  const ava = await signIn(browser, "Ava Chen");
  await newDocument(ava, "Launch plan");
  await editor(ava).click();
  await ava.getByLabel("Text style").selectOption("Heading 1");
  await ava.keyboard.type("Goals");
  await ava.keyboard.press("Enter");
  await ava.getByRole("button", { name: "Bulleted list" }).click();
  await ava.getByRole("button", { name: "Bold" }).click();
  await ava.keyboard.type("Ship it");
  await saved(ava);

  await ava.reload();
  await expect(editor(ava).getByRole("heading", { level: 1, name: "Goals" })).toBeVisible();
  await expect(editor(ava).locator("ul li strong")).toHaveText("Ship it");
});

test("typing then leaving straight away still saves", async ({ browser }) => {
  const ava = await signIn(browser, "Ava Chen");
  await newDocument(ava, "Quick note");
  await editor(ava).click();
  await ava.keyboard.type("Don't lose me");
  await ava.getByRole("link", { name: "Ajaia Docs" }).click();
  await ava.getByRole("link", { name: "Quick note" }).click();
  await expect(editor(ava)).toContainText("Don't lose me");
});

test("a viewer can read a shared document but not change it", async ({ browser }) => {
  const ava = await signIn(browser, "Ava Chen");
  await newDocument(ava, "Board memo");
  await editor(ava).click();
  await ava.keyboard.type("Confidential");
  await saved(ava);
  await share(ava, "priya@example.com", "Can view");

  const priya = await signIn(browser, "Priya Nair");
  await priya.getByRole("region", { name: "Shared with me" }).getByRole("link", { name: "Board memo" }).click();
  await expect(editor(priya)).toHaveText("Confidential");
  await expect(editor(priya)).toHaveAttribute("contenteditable", "false");
  await expect(priya.getByRole("toolbar")).toHaveCount(0);
  await expect(priya.getByText("View only. Owned by Ava Chen.")).toBeVisible();
});

test("when two people edit at once, neither version is lost", async ({ browser }) => {
  const ava = await signIn(browser, "Ava Chen");
  await newDocument(ava, "Pricing");
  await share(ava, "ben@example.com", "Can edit");
  const ben = await signIn(browser, "Ben Ortiz");
  await ben.getByRole("link", { name: "Pricing" }).click();
  await editor(ben).click();
  await ben.keyboard.type("Ben's price");
  await saved(ben);

  await editor(ava).click();
  await ava.keyboard.type("Ava's price");
  await expect(ava.getByRole("alert")).toContainText("Someone else saved this document");
  await ava.getByRole("button", { name: "Save mine as a copy" }).click();
  await expect(ava.getByRole("textbox", { name: "Document title" })).toHaveValue("Pricing (my copy)");
  await expect(editor(ava)).toHaveText("Ava's price");

  await ben.reload();
  await expect(editor(ben)).toHaveText("Ben's price");
});

test("imports a Markdown file as a new document", async ({ browser }) => {
  const ava = await signIn(browser, "Ava Chen");
  await ava.getByLabel("File to import").setInputFiles({
    name: "Meeting notes.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Agenda\n\n1. Budget\n2. Hiring\n"),
  });
  await expect(ava.getByRole("textbox", { name: "Document title" })).toHaveValue("Meeting notes");
  await expect(editor(ava).locator("ol li")).toHaveText(["Budget", "Hiring"]);
});
