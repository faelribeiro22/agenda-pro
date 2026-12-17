import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { App } from "./App";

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
  window.history.replaceState({}, "", "/");
});

function mockFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
): void {
  fetchMock.mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();
    return handler(url, init);
  });
  vi.stubGlobal("fetch", fetchMock);
}

const ownerIdentity = {
  user: { id: "owner-1", email: "owner@example.com", name: "Owner", emailVerified: true },
  isPlatformOwner: true,
  tenant: null,
  membershipId: null,
  permissions: [],
  sessionId: "s1",
  audience: "platform",
};

describe("AgendaPro Admin", () => {
  it("mostra o login quando não há sessão", async () => {
    window.history.replaceState({}, "", "/login");
    mockFetch((url) => {
      if (url.endsWith("/api/v1/me")) {
        return errorResponse(401, "UNAUTHORIZED");
      }
      return errorResponse(404, "NOT_FOUND");
    });

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Entrar no painel" })).toBeTruthy();
  });

  it("bloqueia usuário autenticado que não é platform owner", async () => {
    window.history.replaceState({}, "", "/");
    mockFetch((url) => {
      if (url.endsWith("/api/v1/me")) {
        return jsonResponse({
          ...ownerIdentity,
          isPlatformOwner: false,
          audience: "tenant",
        });
      }
      return errorResponse(404, "NOT_FOUND");
    });

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Acesso restrito" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("não é proprietária da plataforma");
  });

  it("lista tenants e abre o formulário de criação para o owner", async () => {
    window.history.replaceState({}, "", "/");
    mockFetch((url) => {
      if (url.endsWith("/api/v1/me")) {
        return jsonResponse(ownerIdentity);
      }
      if (url.includes("/api/v1/admin/tenants")) {
        return jsonResponse({
          items: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              slug: "tenant-a",
              name: "Tenant A",
              status: "active",
              plan: "free",
              contactEmail: null,
              usage: {
                members: 2,
                activeMembers: 1,
                invitedMembers: 1,
                inactiveMembers: 0,
                roles: 4,
                pendingInvitations: 1,
              },
              createdAt: new Date().toISOString(),
            },
          ],
          page: 1,
          pageSize: 10,
          total: 1,
          totalPages: 1,
        });
      }
      return errorResponse(404, "NOT_FOUND");
    });

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Tenants" })).toBeTruthy();
    const tenantName = await screen.findByText("Tenant A");
    const row = tenantName.closest("tr");
    expect(row).toBeTruthy();
    expect(within(row as HTMLElement).getByText("Ativo")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Novo tenant" }));
    expect(screen.getByRole("heading", { name: "Criar tenant" })).toBeTruthy();
    expect(screen.getByLabelText("E-mail do proprietário do tenant")).toBeTruthy();
  });
});
