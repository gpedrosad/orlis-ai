import { createServer, type AddressInfo, type Server, type Socket } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/health/route";
import { checkDatabase } from "@/lib/health";

/** Mensaje del protocolo de Postgres: tipo + largo + cuerpo. */
function message(type: string, body: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeInt32BE(body.length + 4);
  return Buffer.concat([Buffer.from(type), length, body]);
}
const READY = message("Z", Buffer.from("I"));
const AUTH_OK = Buffer.concat([message("R", Buffer.alloc(4)), READY]);
const SELECT_OK = Buffer.concat([message("C", Buffer.from("SELECT 1\0")), READY]);
const QUERY_ERROR = Buffer.concat([
  message("E", Buffer.from('SERROR\0C28P01\0Mpassword authentication failed for user "usuario_secreto"\0\0')),
  READY,
]);

const SECRETS = ["usuario_secreto", "clave_secreta", "base_secreta", "127.0.0.1", "postgres://", "password", "ECONN"];

let server: Server | undefined;
let sockets: Socket[] = [];

/** Postgres falso: `null` en `onStartup` u `onQuery` significa que se queda callado. */
async function fakePostgres(onStartup: Buffer | null, onQuery: Buffer | null): Promise<void> {
  server = createServer((socket) => {
    sockets.push(socket);
    socket.on("error", () => {});
    let started = false;
    socket.on("data", (data) => {
      if (!started) {
        started = true;
        if (onStartup) socket.write(onStartup);
      } else if (data[0] === "Q".charCodeAt(0) && onQuery) socket.write(onQuery);
    });
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  setDatabasePort((server.address() as AddressInfo).port);
}

function setDatabasePort(port: number) {
  vi.stubEnv("DATABASE_URL", `postgres://usuario_secreto:clave_secreta@127.0.0.1:${port}/base_secreta`);
}

async function health() {
  const res = await GET();
  const text = await res.text();
  return { status: res.status, body: JSON.parse(text) as unknown, text };
}

afterEach(async () => {
  vi.unstubAllEnvs();
  for (const s of sockets) s.destroy();
  sockets = [];
  if (server) await new Promise((resolve) => server!.close(resolve));
  server = undefined;
});

describe("GET /api/health", () => {
  it("responde 200 si la base contesta", async () => {
    await fakePostgres(AUTH_OK, SELECT_OK);
    expect(await health()).toMatchObject({ status: 200, body: { status: "ok", service: "orlis", db: "ok" } });
  });

  it("responde 503 sin filtrar detalles si la consulta falla", async () => {
    await fakePostgres(AUTH_OK, QUERY_ERROR);
    const res = await health();
    expect(res).toMatchObject({ status: 503, body: { status: "error", service: "orlis", db: "unreachable" } });
    for (const secret of SECRETS) expect(res.text).not.toContain(secret);
  });

  it("responde 503 sin filtrar detalles si no se puede conectar", async () => {
    setDatabasePort(1);
    const res = await health();
    expect(res).toMatchObject({ status: 503, body: { db: "unreachable" } });
    for (const secret of SECRETS) expect(res.text).not.toContain(secret);
  });

  it("responde 503 en unos 2 s si la base acepta la conexión pero no contesta", async () => {
    await fakePostgres(null, null);
    const started = performance.now();
    const res = await health();
    expect(res).toMatchObject({ status: 503, body: { status: "error", db: "timeout" } });
    expect(performance.now() - started).toBeLessThan(3500);
    for (const secret of SECRETS) expect(res.text).not.toContain(secret);
  });

  it("responde 503 si falta DATABASE_URL o es inválida", async () => {
    for (const empty of ["", "  "]) {
      vi.stubEnv("DATABASE_URL", empty);
      expect(await health()).toMatchObject({ status: 503, body: { status: "error", db: "not_configured" } });
    }
    vi.stubEnv("DATABASE_URL", "postgres://usuario_secreto:clave_secreta@host:puerto/base");
    expect(await health()).toMatchObject({ status: 503, body: { db: "unreachable" } });
  });
});

describe("checkDatabase", () => {
  it("si la consulta se cuelga corta por timeout, cierra la conexión y no deja rechazos sin manejar", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    try {
      await fakePostgres(AUTH_OK, null);
      expect(await checkDatabase(100)).toBe("timeout");
      await vi.waitFor(() => expect(sockets[0].destroyed).toBe(true));
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off("unhandledRejection", unhandled);
    }
  });

  it("las comprobaciones simultáneas comparten conexión y la siguiente vuelve a comprobar", async () => {
    await fakePostgres(AUTH_OK, SELECT_OK);
    expect(await Promise.all([checkDatabase(), checkDatabase(), checkDatabase()])).toEqual(["ok", "ok", "ok"]);
    expect(sockets).toHaveLength(1);
    expect(await checkDatabase()).toBe("ok");
    expect(sockets).toHaveLength(2);
  });
});
