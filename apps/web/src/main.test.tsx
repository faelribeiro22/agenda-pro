import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { App } from "./App";
import { setActiveTenantId } from "./lib/api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function errorResponse(status: number, code: string): Response {
  return jsonResponse({ error: { code, message: "Erro de teste", requestId: "req-test" } }, status);
}

const fetchMock = vi.fn<typeof fetch>();

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  window.localStorage.clear();
  setActiveTenantId(null);
  window.history.replaceState({}, "", "/");
});

function mockFetchImplementation(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
): void {
  fetchMock.mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();
    return handler(url, init);
  });
  vi.stubGlobal("fetch", fetchMock);
}

describe("AgendaPro web", () => {
  it("exibe o login quando não há sessão e não oferece cadastro público", async () => {
    window.history.replaceState({}, "", "/");
    mockFetchImplementation((url) => {
      if (url.endsWith("/api/v1/me")) {
        return errorResponse(401, "UNAUTHORIZED");
      }
      return errorResponse(404, "NOT_FOUND");
    });

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Entrar" })).toBeTruthy();
    expect(screen.getByText(/Não há cadastro público/)).toBeTruthy();
  });

  it("faz login, resolve o tenant e condiciona a navegação às permissões", async () => {
    window.history.replaceState({}, "", "/login");
    let signedIn = false;
    const requestedHeaders: Array<Headers> = [];

    mockFetchImplementation((url, init) => {
      const headers = new Headers(init?.headers);
      requestedHeaders.push(headers);
      if (url.endsWith("/api/auth/sign-in/email")) {
        signedIn = true;
        return jsonResponse({ user: { id: "u1", email: "alice@example.com" } });
      }
      if (url.endsWith("/api/v1/me")) {
        if (!signedIn) {
          return errorResponse(401, "UNAUTHORIZED");
        }
        return jsonResponse({
          user: { id: "u1", email: "alice@example.com", name: "Alice", emailVerified: true },
          isPlatformOwner: false,
          tenant: {
            id: "11111111-1111-4111-8111-111111111111",
            slug: "tenant-a",
            name: "Tenant A",
            status: "active",
          },
          membershipId: "m1",
          permissions: ["users.read", "users.manage"],
          sessionId: "s1",
          audience: "tenant",
        });
      }
      if (url.includes("/api/v1/me/tenants")) {
        return jsonResponse([
          {
            id: "11111111-1111-4111-8111-111111111111",
            slug: "tenant-a",
            name: "Tenant A",
            membershipId: "m1",
          },
        ]);
      }
      if (url.includes("/api/v1/members")) {
        return jsonResponse({ items: [], page: 1, pageSize: 10, total: 0, totalPages: 0 });
      }
      return errorResponse(404, "NOT_FOUND");
    });

    render(<App />);

    const emailInput = await screen.findByLabelText("E-mail");
    fireEvent.change(emailInput, { target: { value: "alice@example.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "Password123!" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("heading", { name: "Olá, Alice" })).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(within(nav).getByText("Membros")).toBeTruthy();
    expect(within(nav).queryByText("Roles e permissões")).toBeNull();
    expect(within(nav).queryByText("Configurações")).toBeNull();
    expect(within(nav).queryByText("Auditoria")).toBeNull();

    fireEvent.click(within(nav).getByText("Membros"));
    expect(await screen.findByRole("heading", { name: "Membros" })).toBeTruthy();
    expect(await screen.findByText("Nenhum membro encontrado.")).toBeTruthy();
    expect(
      requestedHeaders.some(
        (headers) => headers.get("x-tenant-id") === "11111111-1111-4111-8111-111111111111",
      ),
    ).toBe(true);
  });

  it("permite escolher o tenant quando há múltiplos vínculos", async () => {
    window.history.replaceState({}, "", "/");
    let selectedTenantId: string | null = null;

    mockFetchImplementation((url, init) => {
      const headers = new Headers(init?.headers);
      const hint = headers.get("x-tenant-id");
      if (hint) {
        selectedTenantId = hint;
      }
      if (url.endsWith("/api/v1/me")) {
        return jsonResponse({
          user: { id: "u1", email: "alice@example.com", name: "Alice", emailVerified: true },
          isPlatformOwner: false,
          tenant: hint ? { id: hint, slug: "tenant-b", name: "Tenant B", status: "active" } : null,
          membershipId: hint ? "m2" : null,
          permissions: hint ? ["users.read"] : [],
          sessionId: "s1",
          audience: "tenant",
        });
      }
      if (url.includes("/api/v1/me/tenants")) {
        return jsonResponse([
          {
            id: "11111111-1111-4111-8111-111111111111",
            slug: "tenant-a",
            name: "Tenant A",
            membershipId: "m1",
          },
          {
            id: "22222222-2222-4222-8222-222222222222",
            slug: "tenant-b",
            name: "Tenant B",
            membershipId: "m2",
          },
        ]);
      }
      return errorResponse(404, "NOT_FOUND");
    });

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Selecione um tenant" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Tenant B/ }));

    await waitFor(() => expect(selectedTenantId).toBe("22222222-2222-4222-8222-222222222222"));
    expect(await screen.findByRole("heading", { name: "Olá, Alice" })).toBeTruthy();
    expect(screen.getAllByText(/Tenant B/).length).toBeGreaterThan(0);
  });

  it("aceita convite público exibindo o tenant e envia token com nova senha", async () => {
    const token = "a".repeat(43);
    window.history.replaceState({}, "", `/accept-invitation?token=${token}`);
    let postedBody: Record<string, unknown> | null = null;

    mockFetchImplementation((url, init) => {
      if (url.includes(`/api/v1/invitations/${token}`)) {
        return jsonResponse({
          tenantName: "Tenant A",
          tenantSlug: "tenant-a",
          email: "novo@example.com",
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        });
      }
      if (url.endsWith("/api/v1/invitations/accept")) {
        postedBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        return jsonResponse({
          accepted: true,
          tenant: { id: "t1", slug: "tenant-a", name: "Tenant A" },
          email: "novo@example.com",
          existingUser: false,
        });
      }
      return errorResponse(404, "NOT_FOUND");
    });

    render(<App />);

    expect(await screen.findByText("Tenant A", { exact: false })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Seu nome"), { target: { value: "Novo Usuário" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "Password123!" } });
    fireEvent.click(screen.getByRole("button", { name: "Aceitar convite" }));

    expect(await screen.findByText(/Convite aceito/)).toBeTruthy();
    expect(postedBody).toMatchObject({
      token,
      name: "Novo Usuário",
      password: "Password123!",
    });
  });
});
