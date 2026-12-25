import { describe, expect, it } from "vitest";
import { formatDateTime } from "@/components/format";

describe("formatDateTime", () => {
  it("muestra la hora argentina aunque el servidor corra en otra zona", () => {
    const previous = process.env.TZ;
    process.env.TZ = "UTC";
    try {
      expect(formatDateTime(new Date("2026-12-26T01:30:05Z"))).toMatch(/^25\/12\/2026,? (22|10):30:05/);
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });
});
