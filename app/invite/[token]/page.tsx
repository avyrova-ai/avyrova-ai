import Link from "next/link";
import { acceptInvitationAction } from "@/actions/team";
import { requireUser } from "@/lib/supabase/auth";
import { Button, Card } from "@/components/ui";

export default async function InvitationPage({params,searchParams}:{params:Promise<{token:string}>;searchParams:Promise<{error?:string}>}){await requireUser();const {token}=await params,{error}=await searchParams;return <main className="auth-page"><Card className="auth-card"><h1>Join workspace</h1><p>Accept this invitation to add the workspace to your Avyrova account.</p>{error&&<p className="auth-error">This invitation is invalid, expired, or belongs to a different email address.</p>}<form action={acceptInvitationAction}><input type="hidden" name="token" value={token}/><Button type="submit">Accept invitation</Button></form><Link href="/dashboard">Return to dashboard</Link></Card></main>}
