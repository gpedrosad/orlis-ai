import { expect, test } from "@playwright/test";

// Sin secretos: no se hace login real con Google; se prueba lo público y la protección de rutas.

test("la landing muestra Orlis y el botón de login con Google", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Orlis" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ingresar con Google" })).toBeVisible();
});

test("las páginas privadas redirigen a la landing sin sesión", async ({ page }) => {
  for (const path of ["/chat", "/metrics"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/\?login=required$/);
    await expect(page.getByRole("status")).toContainText("Necesitás iniciar sesión");
  }
});

test("la API rechaza preguntas sin sesión", async ({ request }) => {
  const res = await request.post("/api/ask", { data: { question: "¿Hola?" } });
  expect(res.status()).toBe(401);
});
