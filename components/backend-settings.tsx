"use client";
import { useState, useTransition } from "react";
import { Copy, Loader2, Mail, Plus, Trash2, Users } from "lucide-react";
import { useBackend } from "@/components/backend-provider";
import { Badge, Button, Field, Modal } from "@/components/ui";
import { cancelInvitationAction, inviteTeamMemberAction, removeTeamMemberAction, updateMemberRoleAction } from "@/actions/team";

const notify = (message: string, tone: "success" | "error" | "warning" | "info" = "success") => window.dispatchEvent(new CustomEvent("toast", { detail: { message: message, tone } }));
const roleTone = (role: string): "green" | "blue" | "amber" | "gray" => role === "Owner" ? "green" : role === "Admin" ? "blue" : role === "Manager" ? "amber" : "gray";

export function TeamSettings(){
  const {payload,configured}=useBackend();
  const [invite,setInvite]=useState(false),[pending,start]=useTransition(),[link,setLink]=useState("");
  const canManage=payload?.role==="owner"||payload?.role==="admin";
  const members=payload?.members??[];
  const invitations=payload?.invitations??[];
  const submit=(data:FormData)=>start(async()=>{try{const result=await inviteTeamMemberAction({email:data.get("email"),role:data.get("role")});setLink(`${location.origin}/invite/${result.token}`);notify("Invitation created")}catch(e){notify(e instanceof Error?e.message:"Unable to invite member", "error")}});
  return <>
    <div className="settings-heading"><div><h3>Team</h3><p>Manage members, roles, and pending invitations.</p></div>{canManage&&<Button type="button" onClick={()=>setInvite(true)}><Plus size={15}/>Invite member</Button>}</div>
    <div className="member-list">
      {members.length?members.map(member=><div className="member-row" key={member.id}>
        <span className="avatar">{member.name.split(" ").map(x=>x[0]).join("").slice(0,2)}</span>
        <span className="member-copy"><b>{member.name}{member.userId===payload?.userId&&<em className="you-chip">You</em>}</b><small>{member.email}</small></span>
        <Badge tone={roleTone(member.role)}>{member.role}</Badge>
        <Badge tone="gray">{member.status}</Badge>
        {canManage&&member.role!=="Owner"&&<select className="role-select" value={member.role.toLowerCase()} disabled={pending} aria-label={`Change role for ${member.name}`} onChange={e=>start(async()=>updateMemberRoleAction(member.id,e.target.value))}><option value="admin">Admin</option><option value="manager">Manager</option><option value="agent">Agent</option><option value="viewer">Viewer</option></select>}
        {canManage&&member.role!=="Owner"&&member.userId!==payload?.userId&&<button type="button" className="icon-button" aria-label={`Remove ${member.name}`} onClick={()=>confirm(`Remove ${member.name}?`)&&start(async()=>removeTeamMemberAction(member.id))}><Trash2 size={15}/></button>}
      </div>):<div className="member-empty"><Users size={20}/><b>No team members yet</b><p>{configured?"Invite your first teammate to collaborate on conversations and leads.":"Connect Supabase to manage real workspace members."}</p>{canManage&&<Button type="button" variant="secondary" onClick={()=>setInvite(true)}>Invite member</Button>}</div>}
    </div>
    <h4 className="settings-subheading">Pending invitations</h4>
    {invitations.length?<div className="member-list">{invitations.map(invitation=><div className="member-row pending" key={invitation.id}>
      <span className="avatar invite-avatar"><Mail size={15}/></span>
      <span className="member-copy"><b>{invitation.email}</b><small>Expires {new Date(invitation.expiresAt).toLocaleDateString()}</small></span>
      <Badge tone={roleTone(invitation.role)}>{invitation.role}</Badge>
      <Badge tone="gray">{invitation.status}</Badge>
      {canManage&&invitation.status==="Pending"&&<Button type="button" variant="secondary" disabled={pending} onClick={()=>start(async()=>cancelInvitationAction(invitation.id))}>Cancel</Button>}
    </div>)}</div>:<p className="muted-note">No pending invitations.</p>}
    <Modal open={invite} title="Invite team member" onClose={()=>{setInvite(false);setLink("")}}>{link?<div className="form-grid"><p>Share this one-time invitation link securely:</p><input readOnly value={link}/><Button type="button" onClick={()=>{navigator.clipboard.writeText(link);notify("Invitation link copied")}}><Copy size={14}/>Copy link</Button></div>:<form action={submit} className="form-grid"><Field label="Email"><input name="email" type="email" required placeholder="teammate@company.com"/></Field><Field label="Role"><select name="role" defaultValue="agent"><option value="admin">Admin</option><option value="manager">Manager</option><option value="agent">Agent</option><option value="viewer">Viewer</option></select></Field><Button disabled={pending} type="submit">{pending?<><Loader2 className="spin" size={14}/>Creating…</>:"Create invitation"}</Button></form>}</Modal>
  </>;
}
