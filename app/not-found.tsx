import Link from "next/link";
import { MessageSquare, Sparkles } from "lucide-react";
export default function NotFound(){return <main className="not-found"><div className="not-found-mark"><MessageSquare/><Sparkles/></div><span>404</span><h1>This lead wandered off</h1><p>The page you’re looking for doesn’t exist or has been moved.</p><Link href="/dashboard">Return to dashboard</Link></main>}

