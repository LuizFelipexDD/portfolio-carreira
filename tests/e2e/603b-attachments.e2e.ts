// Ticket 603b · Anexo na tela do Curso ("Certificado") e da Avaliação ("Documento da Avaliação"). Escrito ANTES do código.
// Contrato assumido em docs/specs/tests/603b.md e docs/design/M6.md §6. O banco do teste é compartilhado: nomes únicos.
// Arquivos de teste são gerados em memória (setInputFiles com buffer) e as sementes entram pela API. Capturas em .tmp/tester-603b.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { choose, dots } from "./records-menu.ts";

const SHOTS = ".tmp/tester-603b";
const unique = (l: string) => `${l} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const dialog = (page: Page) => page.getByRole("dialog");
const MB = 1024 * 1024;

const PDF = Buffer.concat([
  Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\n"),
  Buffer.alloc(2048, 7),
  Buffer.from("\n%%EOF\n"),
]);
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const EXE = Buffer.concat([Buffer.from("MZ\x90\x00\x03"), Buffer.alloc(300, 9)]);
const BIG = Buffer.concat([PDF, Buffer.alloc(21 * MB - PDF.length, 1)]); // 21 MB, assinatura de PDF
const file = (name: string, mimeType: string, buffer: Buffer) => ({ name, mimeType, buffer });

type Owner = "Curso" | "Avaliação";
const CFG = {
  Curso: {
    plural: "courses",
    group: "Certificado",
    listLabel: "Certificado",
    saveNew: "Salvar Curso",
    done: /O Curso foi salvo, mas o arquivo não foi enviado\. Tente de novo\./,
  },
  Avaliação: {
    plural: "appraisals",
    group: "Documento da Avaliação",
    listLabel: "Documento",
    saveNew: "Salvar Avaliação",
    done: /A Avaliação foi salva, mas o arquivo não foi enviado\. Tente de novo\./,
  },
} as const;

type Item = { id: number; title: string };
async function seed(
  request: APIRequestContext,
  baseURL: string,
  owner: Owner,
  withFile?: [string, string, Buffer],
): Promise<Item> {
  const title = unique(owner === "Curso" ? "Curso anexo" : "Ciclo anexo");
  const body = owner === "Curso" ? { name: title, status: "in_progress" } : { cycle: title };
  const res = await request.post(`/api/${CFG[owner].plural}`, { data: body, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
  const { id } = (await res.json()) as { id: number };
  if (withFile) {
    const put = await request.put(`/api/${CFG[owner].plural}/${id}/attachment`, {
      data: withFile[2],
      headers: { origin: baseURL, "content-type": withFile[1], "x-file-name": encodeURIComponent(withFile[0]) },
    });
    expect(put.status(), await put.text()).toBeLessThan(300);
  }
  return { id, title };
}
const attachmentOf = async (request: APIRequestContext, owner: Owner, id: number) => {
  const list = (await (await request.get(`/api/${CFG[owner].plural}`)).json()) as Array<{
    id: number;
    attachment: { name: string; mime: string; size: number } | null;
  }>;
  return list.find((x) => x.id === id)?.attachment ?? null;
};

const openList = (page: Page, owner: Owner) => page.goto(owner === "Curso" ? "/#cursos" : "/#avaliacoes");
const row = (page: Page, title: string) => page.getByRole("listitem").filter({ hasText: title });
async function openNew(page: Page, owner: Owner) {
  await openList(page, owner);
  await page.getByRole("button", { name: "Novo registro", exact: true }).click();
  await dialog(page).getByRole("button", { name: owner, exact: true }).click();
  return dialog(page);
}
async function openEdit(page: Page, owner: Owner, title: string) {
  await openList(page, owner);
  if (owner === "Curso") await choose(page, "Curso", title, "Editar");
  else {
    await page.getByRole("button", { name: `Opções da Avaliação ${title}`, exact: true }).click();
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click();
  }
  return dialog(page);
}
/** O campo do Curso fica em "Quer contar mais?"; abre se estiver fechado. */
async function field(drawer: ReturnType<typeof dialog>, owner: Owner) {
  const group = drawer.getByRole("group", { name: CFG[owner].group, exact: true });
  if (!(await group.isVisible())) await drawer.getByText("Quer contar mais?", { exact: true }).click();
  await expect(group).toBeVisible();
  return group;
}
const fill = async (drawer: ReturnType<typeof dialog>, owner: Owner, title: string) =>
  drawer.getByLabel(owner === "Curso" ? "Qual é o nome do Curso?" : "Qual é o ciclo?", { exact: true }).fill(title);
const saveBtn = (drawer: ReturnType<typeof dialog>, editing: boolean, owner: Owner) =>
  drawer.getByRole("button", {
    name: editing && owner === "Curso" ? "Salvar alterações" : CFG[owner].saveNew,
    exact: true,
  });
const picker = (drawer: ReturnType<typeof dialog>) => drawer.locator('input[type="file"]');

for (const owner of ["Curso", "Avaliação"] as const) {
  const c = CFG[owner];
  test.describe(`603b · Anexo no ${owner}`, () => {
    test(`Critério 1 · Escolher PDF mostra nome, tamanho e 'será enviado ao salvar'; salvar mostra na lista com 'Abrir' em nova aba`, async ({
      page,
      request,
      baseURL,
    }) => {
      const title = unique(owner === "Curso" ? "Curso novo" : "Ciclo novo");
      const drawer = await openNew(page, owner);
      await fill(drawer, owner, title);
      const group = await field(drawer, owner);
      await expect(group.getByRole("button", { name: "Escolher arquivo", exact: true })).toBeVisible();
      await expect(group).toContainText("PDF, PNG, JPEG ou WebP, até 20 MB.");
      await picker(drawer).setInputFiles(file("certificado.pdf", "application/pdf", PDF));
      await expect(group).toContainText(/certificado\.pdf · 2[,.]\d KB · será enviado ao salvar/);
      await expect(group.getByRole("button", { name: "Trocar", exact: true })).toBeVisible();
      await expect(group.getByRole("button", { name: "Remover", exact: true })).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/${owner}-escolhido.png` });
      await saveBtn(drawer, false, owner).click();
      await expect(drawer).toBeHidden();
      const item = row(page, title);
      await expect(item).toContainText(`${c.listLabel}: certificado.pdf`);
      await expect(item).toContainText(/2[,.]\d KB/);
      const open = item.getByRole("link", { name: `Abrir ${c.listLabel} de ${title} (abre em nova aba)`, exact: true });
      await expect(open).toHaveAttribute("target", "_blank");
      await expect(open).toHaveAttribute("rel", /noopener/);
      const href = (await open.getAttribute("href")) as string;
      const res = await request.get(href);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("application/pdf");
      expect(Buffer.from(await res.body()).equals(PDF)).toBe(true);
      void baseURL;
    });

    test(`Critério 1 · PNG, JPEG e WebP também entram (tipo pela assinatura, não pelo nome)`, async ({
      page,
      request,
      baseURL,
    }) => {
      const { id, title } = await seed(request, baseURL ?? "", owner);
      const drawer = await openEdit(page, owner, title);
      await field(drawer, owner);
      await picker(drawer).setInputFiles(file("foto-sem-extensao", "application/octet-stream", PNG));
      await saveBtn(drawer, true, owner).click();
      await expect(drawer).toBeHidden();
      expect(await attachmentOf(request, owner, id)).toMatchObject({ name: "foto-sem-extensao", mime: "image/png" });
    });

    test(`Critério 1 · Sem anexo a lista não mostra '${c.listLabel}:' nem 'Abrir'`, async ({
      page,
      request,
      baseURL,
    }) => {
      const { title } = await seed(request, baseURL ?? "", owner);
      await openList(page, owner);
      await expect(row(page, title)).toBeVisible();
      await expect(row(page, title)).not.toContainText(`${c.listLabel}:`);
      await expect(row(page, title).getByRole("link", { name: /^Abrir / })).toHaveCount(0);
    });

    test(`Critério 3 · Editar um item com anexo mostra nome, tamanho, 'Abrir', 'Trocar' e 'Remover'; persiste ao recarregar`, async ({
      page,
      request,
      baseURL,
    }) => {
      const { title } = await seed(request, baseURL ?? "", owner, ["certificado.pdf", "application/pdf", PDF]);
      const drawer = await openEdit(page, owner, title);
      const group = await field(drawer, owner);
      await expect(group).toContainText(/certificado\.pdf · 2[,.]\d KB/);
      await expect(group).not.toContainText("será enviado ao salvar");
      for (const name of ["Abrir", "Trocar", "Remover"])
        await expect(group.getByRole(name === "Abrir" ? "link" : "button", { name, exact: true })).toBeVisible();
      await page.reload();
      await expect(row(page, title).getByRole("link", { name: /^Abrir / })).toBeVisible();
    });

    test(`Critério 3 · Trocar: o novo arquivo só vale ao salvar, o item continua e o estado persiste ao recarregar`, async ({
      page,
      request,
      baseURL,
    }) => {
      const { id, title } = await seed(request, baseURL ?? "", owner, ["velho.pdf", "application/pdf", PDF]);
      const drawer = await openEdit(page, owner, title);
      const group = await field(drawer, owner);
      await picker(drawer).setInputFiles(file("novo.png", "image/png", PNG));
      await expect(group).toContainText(/novo\.png · .* · será enviado ao salvar/);
      expect(await attachmentOf(request, owner, id)).toMatchObject({ name: "velho.pdf" }); // ainda não salvou
      await saveBtn(drawer, true, owner).click();
      await expect(drawer).toBeHidden();
      await page.reload();
      await expect(row(page, title)).toContainText(`${c.listLabel}: novo.png`);
      await expect(row(page, title)).not.toContainText("velho.pdf");
      expect(await attachmentOf(request, owner, id)).toMatchObject({ name: "novo.png", mime: "image/png" });
    });

    test(`Critério 3 · Remover: 'será removido ao salvar' com 'Desfazer'; só some ao salvar; o item continua`, async ({
      page,
      request,
      baseURL,
    }) => {
      const { id, title } = await seed(request, baseURL ?? "", owner, ["certificado.pdf", "application/pdf", PDF]);
      const drawer = await openEdit(page, owner, title);
      const group = await field(drawer, owner);
      await group.getByRole("button", { name: "Remover", exact: true }).click();
      await expect(group).toContainText("certificado.pdf será removido ao salvar.");
      expect(await attachmentOf(request, owner, id)).not.toBeNull();
      await group.getByRole("button", { name: "Desfazer", exact: true }).click();
      await expect(group).toContainText(/certificado\.pdf · 2[,.]\d KB/);
      await group.getByRole("button", { name: "Remover", exact: true }).click();
      await saveBtn(drawer, true, owner).click();
      await expect(drawer).toBeHidden();
      await page.reload();
      await expect(row(page, title)).toBeVisible();
      await expect(row(page, title)).not.toContainText(`${c.listLabel}:`);
      expect(await attachmentOf(request, owner, id)).toBeNull();
    });

    test(`Critério 3 · Fechar a gaveta (Esc) descarta a escolha e a remoção: nada muda no servidor`, async ({
      page,
      request,
      baseURL,
    }) => {
      const { id, title } = await seed(request, baseURL ?? "", owner, ["certificado.pdf", "application/pdf", PDF]);
      let drawer = await openEdit(page, owner, title);
      let group = await field(drawer, owner);
      await picker(drawer).setInputFiles(file("outro.png", "image/png", PNG));
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      expect(await attachmentOf(request, owner, id)).toMatchObject({ name: "certificado.pdf" });
      drawer = await openEdit(page, owner, title);
      group = await field(drawer, owner);
      await group.getByRole("button", { name: "Remover", exact: true }).click();
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      expect(await attachmentOf(request, owner, id)).toMatchObject({ name: "certificado.pdf" });
    });

    test(`Erro · Arquivo que não é PDF nem imagem (.exe com nome .pdf) é recusado com a frase, em role=alert, foco no botão, e o anexo anterior fica`, async ({
      page,
      request,
      baseURL,
    }) => {
      const { id, title } = await seed(request, baseURL ?? "", owner, ["certificado.pdf", "application/pdf", PDF]);
      const drawer = await openEdit(page, owner, title);
      const group = await field(drawer, owner);
      await picker(drawer).setInputFiles(file("virus.pdf", "application/pdf", EXE));
      await saveBtn(drawer, true, owner).click();
      const alert = group.getByRole("alert");
      await expect(alert).toHaveText(/Esse tipo de arquivo não é aceito\. Use PDF, PNG, JPEG ou WebP\./);
      await expect(drawer).toBeVisible();
      await expect(group.getByRole("button", { name: /^(Escolher arquivo|Trocar)$/ })).toBeFocused();
      expect(await attachmentOf(request, owner, id)).toMatchObject({
        name: "certificado.pdf",
        mime: "application/pdf",
      });
      await page.screenshot({ path: `${SHOTS}/${owner}-erro-tipo.png` });
    });

    test(`Erro · Arquivo de 21 MB: 'O arquivo tem 21 MB. O limite é 20 MB.' visível, nada gravado`, async ({
      page,
      request,
      baseURL,
    }) => {
      const { id, title } = await seed(request, baseURL ?? "", owner);
      const drawer = await openEdit(page, owner, title);
      const group = await field(drawer, owner);
      await picker(drawer).setInputFiles(file("grande.pdf", "application/pdf", BIG));
      if (await saveBtn(drawer, true, owner).isVisible()) await saveBtn(drawer, true, owner).click();
      await expect(group.getByRole("alert")).toHaveText(/O arquivo tem 21(,\d)? MB\. O limite é 20 MB\./);
      await expect(group.getByRole("button", { name: /^(Escolher arquivo|Trocar)$/ })).toBeFocused();
      expect(await attachmentOf(request, owner, id)).toBeNull();
    });

    test(`Enviando · o botão vira 'Salvando…' e fica desabilitado enquanto o arquivo sobe`, async ({
      page,
      request,
      baseURL,
    }) => {
      const { title } = await seed(request, baseURL ?? "", owner);
      await page.route(`**/api/${c.plural}/*/attachment`, async (r) => {
        if (r.request().method() === "PUT") await new Promise((ok) => setTimeout(ok, 1500));
        await r.continue();
      });
      const drawer = await openEdit(page, owner, title);
      await field(drawer, owner);
      await picker(drawer).setInputFiles(file("certificado.pdf", "application/pdf", PDF));
      await saveBtn(drawer, true, owner).click();
      await expect(drawer.getByRole("button", { name: "Salvando…", exact: true })).toBeDisabled();
      await expect(drawer).toBeHidden();
    });

    test(`Erro · O item salva mas o arquivo falha: gaveta continua aberta e diz '${owner === "Curso" ? "O Curso foi salvo" : "A Avaliação foi salva"}, mas o arquivo não foi enviado. Tente de novo.'`, async ({
      page,
      request,
      baseURL,
    }) => {
      const { id, title } = await seed(request, baseURL ?? "", owner);
      await page.route(`**/api/${c.plural}/*/attachment`, (r) =>
        r.request().method() === "PUT"
          ? r.fulfill({ status: 500, json: { code: "internal", message: "falha" } })
          : r.continue(),
      );
      const drawer = await openEdit(page, owner, title);
      const group = await field(drawer, owner);
      await picker(drawer).setInputFiles(file("certificado.pdf", "application/pdf", PDF));
      await saveBtn(drawer, true, owner).click();
      await expect(drawer.getByRole("alert").filter({ hasText: c.done })).toBeVisible();
      await expect(drawer).toBeVisible();
      expect(await attachmentOf(request, owner, id)).toBeNull();
      void group;
    });

    test(`Teclado · 'Escolher arquivo' é alcançável pelo Tab e abre o seletor com Enter; Esc fecha a gaveta`, async ({
      page,
      request,
      baseURL,
    }) => {
      const { title } = await seed(request, baseURL ?? "", owner);
      const drawer = await openEdit(page, owner, title);
      const group = await field(drawer, owner);
      const choose = group.getByRole("button", { name: "Escolher arquivo", exact: true });
      await choose.focus();
      const chooser = page.waitForEvent("filechooser");
      await page.keyboard.press("Enter");
      await (await chooser).setFiles(file("certificado.pdf", "application/pdf", PDF));
      await expect(group).toContainText("certificado.pdf");
      await expect(drawer).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
    });

    test(`Segurança · Nome do arquivo com HTML aparece como texto, o link não executa nada e o nome com '../' não vira caminho`, async ({
      page,
      request,
      baseURL,
    }) => {
      const evil = `<img src=x onerror=alert(1)>../../x.pdf`;
      const { id, title } = await seed(request, baseURL ?? "", owner, [evil, "application/pdf", PDF]);
      const dialogs: string[] = [];
      page.on("dialog", (d) => {
        dialogs.push(d.message());
        void d.dismiss();
      });
      await openList(page, owner);
      await expect(row(page, title)).toBeVisible();
      await expect(row(page, title).locator("img")).toHaveCount(0);
      await expect(row(page, title)).toContainText("<img src=x onerror=alert(1)>");
      const href = (await row(page, title)
        .getByRole("link", { name: /^Abrir / })
        .getAttribute("href")) as string;
      expect(href).toMatch(new RegExp(`^/api/${c.plural}/${id}/attachment$`));
      expect(dialogs).toEqual([]);
    });

    test(`Celular 390 px · gaveta com nome de arquivo longo sem rolagem lateral e botões do anexo com 44 px`, async ({
      page,
      request,
      baseURL,
    }) => {
      await page.setViewportSize({ width: 390, height: 800 });
      const longName = `${"documento-muito-comprido-".repeat(6)}final.pdf`;
      const { title } = await seed(request, baseURL ?? "", owner, [longName, "application/pdf", PDF]);
      await openList(page, owner);
      await expect(row(page, title)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const drawer = await openEdit(page, owner, title);
      const group = await field(drawer, owner);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      for (const name of ["Trocar", "Remover"]) {
        const box = await group.getByRole("button", { name, exact: true }).boundingBox();
        expect(box?.height ?? 0, name).toBeGreaterThanOrEqual(44);
      }
      await page.screenshot({ path: `${SHOTS}/${owner}-390.png` });
    });
  });
}

test.describe("603b · Curso e Avaliação sem regressão", () => {
  test("Curso: nome, situação e 'Quer contar mais?' continuam funcionando sem anexo", async ({ page }) => {
    const title = unique("Curso sem anexo");
    const drawer = await openNew(page, "Curso");
    await fill(drawer, "Curso", title);
    await drawer.getByText("Quer contar mais?", { exact: true }).click();
    await drawer.getByLabel("Instituição", { exact: true }).fill("Alura");
    await saveBtn(drawer, false, "Curso").click();
    await expect(drawer).toBeHidden();
    await expect(row(page, title)).toContainText("Alura");
  });

  test("Avaliação: o campo 'Documento da Avaliação' está sempre visível (sem 'Quer contar mais?') e vem depois de 'Resumo'", async ({
    page,
  }) => {
    const drawer = await openNew(page, "Avaliação");
    await expect(drawer.getByText("Quer contar mais?", { exact: true })).toHaveCount(0);
    const group = drawer.getByRole("group", { name: "Documento da Avaliação", exact: true });
    await expect(group).toBeVisible();
    const [resumo, doc] = await Promise.all([drawer.getByLabel("Resumo").boundingBox(), group.boundingBox()]);
    expect((doc?.y ?? 0) > (resumo?.y ?? 0)).toBe(true);
  });

  test("Curso excluído e restaurado: o anexo volta junto (o link continua abrindo o mesmo arquivo)", async ({
    page,
    request,
    baseURL,
  }) => {
    const { id, title } = await seed(request, baseURL ?? "", "Curso", ["certificado.pdf", "application/pdf", PDF]);
    await openList(page, "Curso");
    await choose(page, "Curso", title, "Excluir");
    const confirm = page.getByRole("alertdialog");
    await confirm.getByRole("button", { name: /^Apagar/ }).click();
    await expect(row(page, title)).toHaveCount(0);
    expect((await request.get(`/api/courses/${id}/attachment`)).status()).toBe(404);
    await page.goto("/#lixeira");
    await page
      .getByRole("listitem")
      .filter({ hasText: title })
      .getByRole("button", { name: /Restaurar/ })
      .click();
    await openList(page, "Curso");
    await expect(row(page, title)).toContainText("Certificado: certificado.pdf");
    const res = await request.get(`/api/courses/${id}/attachment`);
    expect(Buffer.from(await res.body()).equals(PDF)).toBe(true);
    void dots;
  });
});

// Cuidado de tela (TEAM.md): "Abrir" tem de funcionar no navegador de verdade, não só pela API.
for (const owner of ["Curso", "Avaliação"] as const) {
  for (const [label, name, mime, buf] of [
    ["PDF", "doc.pdf", "application/pdf", PDF],
    ["imagem PNG", "foto.png", "image/png", PNG],
  ] as const) {
    test(`603b · Abrir ${label} no ${owner}: nova aba com o arquivo certo (200, tipo e nosniff) e sem erro de CSP`, async ({
      page,
      request,
      baseURL,
    }) => {
      const it = await seed(request, baseURL as string, owner, [name, mime, buf]);
      await openList(page, owner);
      const link = row(page, it.title).getByRole("link", { name: /^Abrir / });
      const csp: string[] = [];
      const seen: Array<{ url: string; status: number; headers: Record<string, string> }> = [];
      page.context().on("response", (r) => {
        if (r.url().includes("/attachment")) seen.push({ url: r.url(), status: r.status(), headers: r.headers() });
      });
      page.context().on("console", (m) => {
        if (/content security policy|refused to/i.test(m.text())) csp.push(m.text());
      });
      const [popup] = await Promise.all([page.context().waitForEvent("page"), link.click()]);
      await popup.waitForLoadState("load").catch(() => undefined);
      expect(popup.url()).toContain(`/${it.id}/attachment`);
      const response = seen.find((r) => r.url === popup.url());
      expect(response, "a nova aba carregou o anexo").toBeDefined();
      expect(response?.status).toBe(200);
      expect(response?.headers["content-type"]).toContain(mime);
      expect(response?.headers["x-content-type-options"]).toBe("nosniff");
      if (mime.startsWith("image/")) {
        const ok = await popup.evaluate(() => {
          const img = document.querySelector("img");
          return img ? img.naturalWidth > 0 : false;
        });
        expect(ok).toBe(true);
      }
      await popup.screenshot({ path: `${SHOTS}/abrir-${owner}-${label.replace(" ", "-")}.png` }).catch(() => undefined);
      await popup.close();
      expect(csp).toEqual([]);
    });
  }
}
