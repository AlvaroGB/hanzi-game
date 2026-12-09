// ============================================================
// PAGE HEADER — the one title block every top-level screen opens with
// ------------------------------------------------------------
// Title, an optional one-line subtitle, and an optional right-side actions
// slot. Horizontal position comes from the shell (`--mn-page-gutter` on
// `.mn-scroll` at desktop widths; the header pads itself with the same token
// on phones), so screens that use this header line up at the same x without
// any per-screen padding.
//
//   <PageHeader
//     title="Today"
//     subtitle={<>学而时习之 · Learn and practise often</>}
//     actions={<IconButton … />}
//   />
// ============================================================

export default function PageHeader({ title, subtitle = null, actions = null, className = '' }) {
  return (
    <header className={['mn-page-header', className].filter(Boolean).join(' ')}>
      <div className="mn-page-header-copy">
        <h1 className="mn-page-title">{title}</h1>
        {subtitle ? <div className="mn-page-subtitle">{subtitle}</div> : null}
      </div>
      {actions ? <div className="mn-page-header-actions">{actions}</div> : null}
    </header>
  );
}
