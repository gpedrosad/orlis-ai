import { X509Certificate } from "node:crypto";
import tls from "node:tls";
import { describe, expect, it } from "vitest";
import ConnectionParameters from "pg/lib/connection-parameters";
import { pgConnectionConfig } from "@/lib/pg-connection";
import { SUPABASE_ROOT_CA_2021 } from "@/lib/supabase-ca";

const pooler = (query = "") =>
  `postgres://postgres.abcdefghijklmnop:clave@aws-0-sa-east-1.pooler.supabase.com:6543/postgres${query}`;

describe("pgConnectionConfig", () => {
  it("con Supabase y sslmode=require verifica contra la CA de Supabase", () => {
    const cfg = pgConnectionConfig(pooler("?sslmode=require"));
    expect(cfg.connectionString).toBe(pooler());
    expect(cfg.ssl).toEqual({ ca: SUPABASE_ROOT_CA_2021, rejectUnauthorized: true });
    // pg deja que la URL pise `ssl`: sin sslmode en la URL, la opción llega a la conexión.
    const params = new ConnectionParameters(cfg);
    expect(params.ssl).toEqual({ ca: SUPABASE_ROOT_CA_2021, rejectUnauthorized: true });
  });

  it("también aplica a prefer, verify-ca y verify-full, y al host directo", () => {
    for (const mode of ["prefer", "verify-ca", "verify-full"]) {
      expect(pgConnectionConfig(pooler(`?sslmode=${mode}`)).ssl).toBeDefined();
    }
    const direct = pgConnectionConfig("postgres://postgres:clave@db.abcdefghijklmnop.supabase.co:5432/postgres?sslmode=require");
    expect(direct.ssl).toBeDefined();
    expect(direct.connectionString).not.toContain("sslmode");
  });

  it("conserva los demás parámetros de la URL", () => {
    const cfg = pgConnectionConfig(pooler("?sslmode=require&application_name=orlis"));
    expect(cfg.connectionString).toContain("application_name=orlis");
  });

  it("no cambia conexiones que no son de Supabase", () => {
    for (const cs of [
      "postgres://u:p@127.0.0.1:55432/postgres",
      "postgres://u:p@127.0.0.1:5432/postgres?sslmode=require",
      "postgres://u:p@db.example.com:5432/postgres?sslmode=require",
    ]) {
      expect(pgConnectionConfig(cs)).toEqual({ connectionString: cs });
    }
  });

  it("respeta sslmode=disable, sslrootcert y uselibpqcompat", () => {
    for (const cs of [
      pooler("?sslmode=disable"),
      pooler(),
      pooler("?sslmode=require&sslrootcert=/etc/ca.pem"),
      pooler("?sslmode=require&uselibpqcompat=true"),
      "no es una url",
    ]) {
      expect(pgConnectionConfig(cs)).toEqual({ connectionString: cs });
    }
  });

  it("incluye hosts parecidos solo si son de Supabase", () => {
    const cs = "postgres://u:p@supabase.com.example.org:5432/db?sslmode=require";
    expect(pgConnectionConfig(cs)).toEqual({ connectionString: cs });
  });
});

describe("SUPABASE_ROOT_CA_2021", () => {
  it("es la CA raíz de Supabase esperada y sigue vigente", () => {
    const cert = new X509Certificate(SUPABASE_ROOT_CA_2021);
    expect(cert.subject).toContain("CN=Supabase Root 2021 CA");
    expect(cert.fingerprint256).toBe(
      "80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA",
    );
    expect(cert.ca).toBe(true);
    expect(new Date(cert.validTo).getTime()).toBeGreaterThan(Date.now());
    expect(tls.rootCertificates.length).toBeGreaterThan(0);
  });
});
