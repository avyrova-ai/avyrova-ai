export default function ProductRouteLoading() {
  return <div className="route-loading" role="status" aria-label="Loading workspace">
    <aside className="route-loading-sidebar">
      <span className="route-loading-logo" />
      <span className="route-loading-workspace" />
      {Array.from({ length: 10 }, (_, index) => <span className="route-loading-nav" key={index} />)}
    </aside>
    <div className="route-loading-main">
      <header><span /><span /></header>
      <main>
        <span className="route-loading-title" />
        <span className="route-loading-subtitle" />
        <div className="route-loading-metrics">{Array.from({ length: 4 }, (_, index) => <span key={index} />)}</div>
        <div className="route-loading-content"><span /><span /></div>
        <div className="route-loading-rows">{Array.from({ length: 4 }, (_, index) => <span key={index} />)}</div>
      </main>
    </div>
  </div>;
}
