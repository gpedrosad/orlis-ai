export default function DashboardLoading() {
  return (
    <div className="chat-stack" aria-live="polite" aria-busy="true">
      <div className="page-header">
        <div className="page-header-copy" style={{ width: "100%" }}>
          <div className="skeleton-line" style={{ width: 120, height: 22 }} />
          <div className="skeleton-line" style={{ width: 220, height: 32 }} />
          <div className="skeleton-line" style={{ width: "60%" }} />
        </div>
      </div>

      <div className="card skeleton-card">
        <div className="row">
          <span className="spinner" aria-hidden="true" />
          <strong>Cargando…</strong>
        </div>
        <div className="skeleton-line" style={{ width: "90%" }} />
        <div className="skeleton-line" style={{ width: "74%" }} />
        <div className="skeleton-line" style={{ width: "52%" }} />
      </div>
    </div>
  );
}
