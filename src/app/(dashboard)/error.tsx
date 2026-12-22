"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertIcon } from "@/components/Icons";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[dashboard:error]", error);
  }, [error]);

  return (
    <div className="empty-state" role="alert">
      <span className="empty-state-icon">
        <AlertIcon size={24} />
      </span>
      <h2>Ocurrió un error al cargar esta sección</h2>
      <p>
        No pudimos mostrar el contenido en este momento. Podés reintentar o volver a la página principal.
      </p>
      <div className="row">
        <button type="button" className="btn-sm" onClick={() => reset()}>
          Reintentar
        </button>
        <Link href="/" className="button secondary btn-sm">
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
