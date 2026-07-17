import "server-only";
import { repositoryContext } from "@/repositories/context";
import { databaseFailure } from "@/lib/errors";

/**
 * Server-side foundation for dashboard cards; never ships all records to the browser.
 * Identity funnel counts are derived from the customer/lead records themselves
 * (not by re-counting events), so the existing lead.created stream is never
 * double-counted.
 */
export async function getWidgetAnalytics(){
  const {supabase,organizationId}=await repositoryContext();
  const widgetLeads=()=>supabase.from("leads").select("id",{count:"exact",head:true}).eq("organization_id",organizationId).eq("source","website_widget");
  const widgetCustomers=()=>supabase.from("customers").select("id",{count:"exact",head:true}).eq("organization_id",organizationId).contains("tags",["website_widget"]);
  const [conversations,leads,responses,appointments,identified,contactable,qualified]=await Promise.all([
    supabase.from("conversations").select("id",{count:"exact",head:true}).eq("organization_id",organizationId).eq("channel","website"),
    widgetLeads(),
    supabase.from("messages").select("id",{count:"exact",head:true}).eq("organization_id",organizationId).eq("sender_type","ai").contains("metadata",{channel:"website_widget"}),
    supabase.from("appointments").select("id",{count:"exact",head:true}).eq("organization_id",organizationId).ilike("notes","%Booked by Ava%"),
    widgetCustomers().not("identified_at","is",null),
    widgetCustomers().or("normalized_email.not.is.null,normalized_phone.not.is.null"),
    widgetLeads().in("status",["qualified","booked","converted"]),
  ]);
  const error=[conversations,leads,responses,appointments,identified,contactable,qualified].find(result=>result.error)?.error;
  if(error)throw databaseFailure(error);
  const widgetConversations=conversations.count??0,identifiedLeads=identified.count??0;
  return {
    widgetConversations,
    leadsCreated:leads.count??0,
    responseCount:responses.count??0,
    appointmentsBooked:appointments.count??0,
    anonymousConversations:Math.max(0,widgetConversations-identifiedLeads),
    identifiedLeads,
    contactableLeads:contactable.count??0,
    qualifiedLeads:qualified.count??0,
    identityConversionRate:widgetConversations?Math.round((identifiedLeads/widgetConversations)*100)/100:0,
  };
}
