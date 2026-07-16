export default function OnboardingLoading() {
  return <main className="onboarding-page onboarding-loading" role="status" aria-label="Loading onboarding">
    <header className="onboarding-topbar"><span className="skeleton onboarding-logo-skeleton" /><span className="skeleton onboarding-badge-skeleton" /></header>
    <div className="onboarding-layout"><aside className="onboarding-guide"><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></aside><section className="onboarding-card"><div className="skeleton-wrap"><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div></section></div>
  </main>;
}
