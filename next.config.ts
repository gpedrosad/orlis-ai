import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Imagen Docker mínima (ver Dockerfile).
  output: "standalone",
  // `pg` usa módulos nativos opcionales: que Next no intente empaquetarlo.
  serverExternalPackages: ["pg"],
  poweredByHeader: false,
};

export default nextConfig;
