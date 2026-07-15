import type { Appointment, Conversation, Customer, Integration, Lead, Notification, Service } from "@/types";

export const DEMO_DATE = new Date(2026, 6, 16, 12);
export const teamMembers = ["Ali Raza", "Sofia Chen", "Omar Khan", "Sam Reed", "Maya Singh"] as const;
const iso = (offset: number) => { const date = new Date(DEMO_DATE); date.setDate(date.getDate() + offset); return date.toISOString().slice(0, 10); };

const profiles = [
  ["u1", "Sarah Johnson", "sarah.johnson@example.com", "(512) 555-1100", "Austin, TX", "AC Repair", "WhatsApp", "Qualified", 780, "Ali Raza"],
  ["u2", "Mike Thompson", "mike.thompson@example.com", "(512) 555-1101", "Round Rock, TX", "AC Installation", "Website", "Contacted", 4200, "Sofia Chen"],
  ["u3", "Emma Wilson", "emma.wilson@example.com", "(512) 555-1102", "Pflugerville, TX", "House Cleaning", "Instagram", "New", 360, "Ali Raza"],
  ["u4", "James Anderson", "james.anderson@example.com", "(512) 555-1103", "Cedar Park, TX", "Plumbing", "Messenger", "Qualified", 540, "Omar Khan"],
  ["u5", "Lisa Martinez", "lisa.martinez@example.com", "(512) 555-1104", "Austin, TX", "AC Maintenance", "WhatsApp", "New", 198, "Sofia Chen"],
  ["u6", "David Brown", "david.brown@example.com", "(512) 555-1105", "Round Rock, TX", "Plumbing", "Referral", "Converted", 680, "Omar Khan"],
  ["u7", "Olivia Davis", "olivia.davis@example.com", "(512) 555-1106", "Pflugerville, TX", "Emergency HVAC", "Website", "Qualified", 920, "Ali Raza"],
  ["u8", "Noah Clark", "noah.clark@example.com", "(512) 555-1107", "Cedar Park, TX", "AC Repair", "Referral", "Contacted", 650, "Sofia Chen"],
  ["u9", "Liam Walker", "liam.walker@example.com", "(512) 555-1108", "Austin, TX", "AC Installation", "Website", "Lost", 3900, "Ali Raza"],
  ["u10", "Sophia Hall", "sophia.hall@example.com", "(512) 555-1109", "Round Rock, TX", "House Cleaning", "Instagram", "Converted", 420, "Sofia Chen"],
  ["u11", "Mason Young", "mason.young@example.com", "(512) 555-1110", "Pflugerville, TX", "Plumbing", "WhatsApp", "New", 475, "Omar Khan"],
  ["u12", "Isabella King", "isabella.king@example.com", "(512) 555-1111", "Cedar Park, TX", "AC Maintenance", "Referral", "Qualified", 240, "Ali Raza"],
  ["u13", "Ethan Wright", "ethan.wright@example.com", "(512) 555-1112", "Austin, TX", "Emergency HVAC", "Website", "Contacted", 1100, "Sofia Chen"],
  ["u14", "Mia Scott", "mia.scott@example.com", "(512) 555-1113", "Round Rock, TX", "AC Repair", "Instagram", "Converted", 860, "Omar Khan"],
  ["u15", "Lucas Green", "lucas.green@example.com", "(512) 555-1114", "Pflugerville, TX", "AC Installation", "WhatsApp", "New", 4400, "Ali Raza"],
  ["u16", "Amelia Baker", "amelia.baker@example.com", "(512) 555-1115", "Cedar Park, TX", "House Cleaning", "Referral", "Qualified", 510, "Sofia Chen"],
] as const;

export const leads: Lead[] = profiles.map((p, index) => ({
  id: `l${index + 1}`, customerId: p[0], name: p[1], email: p[2], phone: p[3], location: p[4], service: p[5], source: p[6], status: p[7], value: p[8], assignee: p[9], activity: index < 2 ? "Today" : index < 5 ? "Yesterday" : `${index - 2} days ago`,
}));

const conversationCopy = [
  ["c1", "u1", "My AC is not cooling", "2m", "WhatsApp", 2, true, "Customer reports weak cooling and prefers tomorrow afternoon.", "My AC stopped cooling this morning. Can someone take a look?"],
  ["c2", "u2", "Do you offer same-day service?", "8m", "Website", 1, true, "Customer is comparing installation options and asked for same-day assessment.", "Do you offer same-day visits for a new AC installation quote?"],
  ["c3", "u3", "How much for a deep clean?", "14m", "Instagram", 0, false, "Customer wants a deep clean for a three-bedroom home next week.", "How much is a deep clean for a three-bedroom house?"],
  ["c4", "u4", "I need help with plumbing", "24m", "Messenger", 0, true, "Customer has a leaking kitchen fixture and requested a human callback.", "My kitchen faucet is leaking and I need help today."],
  ["c5", "u5", "Are you available tomorrow?", "31m", "WhatsApp", 3, false, "Customer is looking for preventive AC maintenance tomorrow morning.", "Are you available tomorrow morning for AC maintenance?"],
] as const;

export const conversations: Conversation[] = conversationCopy.map((row, index) => {
  const lead = leads.find((item) => item.customerId === row[1])!;
  const messages = [
    { id: `${row[0]}-m1`, sender: "customer" as const, text: row[8], time: "10:24 AM" },
    { id: `${row[0]}-m2`, sender: "ai" as const, text: `I’m Ava, Avyrova’s AI receptionist. I can help with ${lead.service.toLowerCase()}. Could you confirm your preferred appointment time?`, time: "10:25 AM" },
    { id: `${row[0]}-m3`, sender: "customer" as const, text: index === 1 ? "This afternoon would be ideal. I’m in Round Rock." : `Tomorrow afternoon works. My address is in ${lead.location}.`, time: "10:26 AM" },
    { id: `${row[0]}-m4`, sender: "system" as const, text: "Lead qualified by Ava", time: "10:27 AM" },
  ];
  return { id: row[0], customerId: row[1], name: lead.name, initials: lead.name.split(" ").map(x => x[0]).join(""), email: lead.email, phone: lead.phone, location: lead.location, service: lead.service, leadStatus: lead.status, estimatedValue: lead.value, assignee: lead.assignee, summary: row[7], tags: index === 0 ? ["Urgent", "Residential"] : ["Residential"], preview: row[2], time: row[3], channel: row[4], unread: row[5], online: row[6], status: "Open", aiActive: true, messages };
});

export const serviceCatalog: Service[] = [
  ["AC Repair", "HVAC", "Fast diagnostics and reliable cooling repairs.", 149, "60–90 min", 38],
  ["AC Installation", "HVAC", "High-efficiency system installation and setup.", 3200, "4–6 hours", 12],
  ["AC Maintenance", "HVAC", "Seasonal tune-up to keep systems efficient.", 99, "60 min", 44],
  ["Emergency HVAC", "HVAC", "Priority after-hours heating and cooling support.", 249, "60–120 min", 19],
  ["Plumbing", "Home Services", "Repairs for leaks, clogs, fixtures, and pipes.", 129, "60–120 min", 27],
  ["House Cleaning", "Cleaning", "Thorough recurring and one-time home cleaning.", 180, "2–3 hours", 31],
].map(([name, category, description, price, duration, bookings], index) => ({ id: `s${index + 1}`, name, category, description, price, duration, bookings, active: index !== 3 } as Service));

const serviceId = (name: string) => serviceCatalog.find(s => s.name === name)!.id;
export const appointments: Appointment[] = [
  { id: "a1", customerId: "u1", serviceId: serviceId("AC Repair"), customer: "Sarah Johnson", service: "AC Repair", date: iso(0), time: "9:00 AM", duration: "1h", durationMinutes: 60, location: "Austin, TX", technician: "Omar Khan", status: "Confirmed" },
  { id: "a2", customerId: "u2", serviceId: serviceId("AC Installation"), customer: "Mike Thompson", service: "AC Installation", date: iso(0), time: "11:30 AM", duration: "2h", durationMinutes: 120, location: "Round Rock, TX", technician: "Sam Reed", status: "Pending" },
  { id: "a3", customerId: "u3", serviceId: serviceId("House Cleaning"), customer: "Emma Wilson", service: "House Cleaning", date: iso(1), time: "1:00 PM", duration: "2h", durationMinutes: 120, location: "Pflugerville, TX", technician: "Maya Singh", status: "Confirmed" },
  { id: "a4", customerId: "u6", serviceId: serviceId("Plumbing"), customer: "David Brown", service: "Plumbing", date: iso(2), time: "3:30 PM", duration: "1h", durationMinutes: 60, location: "Round Rock, TX", technician: "Omar Khan", status: "Completed" },
  { id: "a5", customerId: "u5", serviceId: serviceId("AC Maintenance"), customer: "Lisa Martinez", service: "AC Maintenance", date: iso(-1), time: "10:00 AM", duration: "1h", durationMinutes: 60, location: "Austin, TX", technician: "Sam Reed", status: "Confirmed" },
  { id: "a6", customerId: "u7", serviceId: serviceId("Emergency HVAC"), customer: "Olivia Davis", service: "Emergency HVAC", date: iso(3), time: "2:00 PM", duration: "2h", durationMinutes: 120, location: "Pflugerville, TX", technician: "Maya Singh", status: "Confirmed" },
];

export const customers: Customer[] = leads.slice(0, 12).map((lead) => ({
  id: lead.customerId, name: lead.name, email: lead.email, phone: lead.phone, location: lead.location,
  conversations: conversations.filter(c => c.customerId === lead.customerId).length,
  appointments: appointments.filter(a => a.customerId === lead.customerId).length,
  value: lead.value, lastContact: lead.activity, status: lead.status === "Lost" ? "Inactive" : "Active",
}));

const integrationRows: Array<[string, string, string, boolean]> = [
  ["WhatsApp", "WA", "Manage customer conversations from WhatsApp Business.", true], ["Website Chat", "WC", "Add Avyrova to your website in minutes.", true], ["Twilio SMS", "TS", "Send and receive business text messages.", false], ["Google Calendar", "GC", "Sync appointments and availability automatically.", true], ["Outlook Calendar", "OC", "Keep Microsoft calendars in sync.", false], ["Gmail", "GM", "Connect customer email to one shared inbox.", false], ["HubSpot", "HS", "Send qualified leads to your CRM.", false], ["Salesforce", "SF", "Keep enterprise customer records aligned.", false], ["Zapier", "ZA", "Automate workflows across thousands of apps.", false], ["Stripe", "ST", "Simulate payment and invoice connections.", false],
];
export const integrations: Integration[] = integrationRows.map(([name, initials, description, connected]) => ({ name, initials, description, connected }));

export const notifications: Notification[] = [
  { id: "n1", title: "New qualified lead", body: "Sarah asked Ava about AC repair in Austin.", time: "2 min ago", read: false },
  { id: "n2", title: "Appointment requested", body: "Mike requested an installation assessment.", time: "18 min ago", read: false },
  { id: "n3", title: "Ava handoff", body: "James requested a human team member.", time: "1 hr ago", read: true },
];

export const chartData = [
  { day: "Jul 10", all: 42, ai: 34, human: 8 }, { day: "Jul 11", all: 56, ai: 44, human: 12 }, { day: "Jul 12", all: 51, ai: 41, human: 10 }, { day: "Jul 13", all: 68, ai: 55, human: 13 }, { day: "Jul 14", all: 61, ai: 50, human: 11 }, { day: "Jul 15", all: 76, ai: 64, human: 12 }, { day: "Jul 16", all: 84, ai: 72, human: 12 },
];
