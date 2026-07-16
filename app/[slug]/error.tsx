"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui";

export default function ProductRouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="setup-required-page" role="alert">
    <section className="setup-required-card">
      <span className="setup-required-icon"><AlertTriangle size={25}/></span>
      <h1>We could not load this workspace</h1>
      <p>Your data is still safe. Check your connection and try loading the page again.</p>
      <Button type="button" onClick={reset}><RefreshCw size={15}/>Try again</Button>
    </section>
  </main>;
}
