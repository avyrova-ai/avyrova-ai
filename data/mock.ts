import type { Appointment, Conversation, Customer, Integration, Lead, Notification, Service } from "@/types";

const baseMessages = (question: string) => [
  { id: "m1", sender: "customer" as const, text: question, time: "10:24 AM" },
  { id: "m2", sender: "ai" as const, text: "I can help with that. Could you share your address and preferred appointment time?", time: "10:24 AM" },
  { id: "m3", sender: "customer" as const, text: "I’m in Austin and tomorrow afternoon works best.", time: "10:26 AM" },
  { id: "m4", sender: "system" as const, text: "Lead qualified by LeadPilot AI", time: "10:26 AM" },
];

const conversationRows: Array<[string, string, string, string, string, Conversation["channel"], number, boolean]> = [
  ["c1", "Sarah Johnson", "SJ", "My AC is not cooling…", "2m", "WhatsApp", 2, true],
  ["c2", "Mike Thompson", "MT", "Do you offer same-day service?", "8m", "Website", 1, true],
  ["c3", "Emma Wilson", "EW", "How much for a deep clean?", "14m", "Instagram", 0, false],
  ["c4", "James Anderson", "JA", "I need help with plumbing.", "24m", "Messenger", 0, true],
  ["c5", "Lisa Martinez", "LM", "Are you available tomorrow?", "31m", "WhatsApp", 3, false],
];
export const conversations: Conversation[] = conversationRows.map(([id, name, initials, preview, time, channel, unread, online]) => ({ id, name, initials, preview, time, channel, unread, online, status: "Open", messages: baseMessages(preview) }));

const names = ["Sarah Johnson", "Mike Thompson", "Emma Wilson", "David Brown", "Olivia Davis", "Noah Clark", "Ava Lewis", "Liam Walker", "Sophia Hall", "Mason Young", "Isabella King", "Ethan Wright", "Mia Scott", "Lucas Green", "Amelia Baker", "Henry Adams"];
const services = ["AC Repair", "AC Installation", "House Cleaning", "Plumbing", "AC Maintenance", "Emergency HVAC"];
const locations = ["Austin, TX", "Round Rock, TX", "Pflugerville, TX", "Cedar Park, TX"];
const sources = ["Website", "WhatsApp", "Instagram", "Referral"];
const statuses: Lead["status"][] = ["New", "Qualified", "Contacted", "Converted", "Lost"];
export const leads: Lead[] = names.map((name, index) => ({ id: `l${index + 1}`, name, email: `${name.toLowerCase().replace(" ", ".")}@example.com`, phone: `(512) 555-${String(1100 + index)}`, service: services[index % services.length], location: locations[index % locations.length], source: sources[index % sources.length], status: statuses[index % statuses.length], value: 350 + index * 125, activity: index < 2 ? "Today" : `${index} days ago`, assignee: index % 3 === 0 ? "Ali Raza" : index % 3 === 1 ? "Sofia Chen" : "Unassigned" }));

export const appointments: Appointment[] = [
  { id: "a1", customer: "Sarah Johnson", service: "AC Repair", date: "2026-07-16", time: "9:00 AM", duration: "1h", location: "Austin, TX", technician: "Omar Khan", status: "Confirmed" },
  { id: "a2", customer: "Mike Thompson", service: "AC Installation", date: "2026-07-16", time: "11:30 AM", duration: "2h", location: "Round Rock, TX", technician: "Sam Reed", status: "Pending" },
  { id: "a3", customer: "Emma Wilson", service: "House Cleaning", date: "2026-07-17", time: "1:00 PM", duration: "2h", location: "Pflugerville, TX", technician: "Maya Singh", status: "Confirmed" },
  { id: "a4", customer: "David Brown", service: "Plumbing", date: "2026-07-18", time: "3:30 PM", duration: "1h", location: "Cedar Park, TX", technician: "Omar Khan", status: "Completed" },
];

export const serviceCatalog: Service[] = [
  ["AC Repair", "HVAC", "Fast diagnostics and reliable cooling repairs.", 149, "60–90 min", 38],
  ["AC Installation", "HVAC", "High-efficiency system installation and setup.", 3200, "4–6 hours", 12],
  ["AC Maintenance", "HVAC", "Seasonal tune-up to keep systems efficient.", 99, "60 min", 44],
  ["Emergency HVAC", "HVAC", "Priority after-hours heating and cooling support.", 249, "60–120 min", 19],
  ["Plumbing", "Home Services", "Repairs for leaks, clogs, fixtures, and pipes.", 129, "60–120 min", 27],
  ["House Cleaning", "Cleaning", "Thorough recurring and one-time home cleaning.", 180, "2–3 hours", 31],
].map(([name, category, description, price, duration, bookings], index) => ({ id: `s${index + 1}`, name, category, description, price, duration, bookings, active: index !== 3 } as Service));

export const customers: Customer[] = leads.slice(0, 10).map((lead, index) => ({ id: `u${index + 1}`, name: lead.name, email: lead.email, phone: lead.phone, location: lead.location, conversations: 2 + index, appointments: index % 4, value: lead.value * 2, lastContact: lead.activity, status: index === 8 ? "Inactive" : "Active" }));

const integrationRows: Array<[string, string, string, boolean]> = [
  ["WhatsApp", "WA", "Manage customer conversations from WhatsApp Business.", true], ["Website Chat", "WC", "Add LeadPilot to your website in minutes.", true], ["Twilio SMS", "TS", "Send and receive business text messages.", false], ["Google Calendar", "GC", "Sync appointments and availability automatically.", true], ["Outlook Calendar", "OC", "Keep Microsoft calendars in sync.", false], ["Gmail", "GM", "Connect customer email to one shared inbox.", false], ["HubSpot", "HS", "Send qualified leads to your CRM.", false], ["Salesforce", "SF", "Keep enterprise customer records aligned.", false], ["Zapier", "ZA", "Automate workflows across thousands of apps.", false], ["Stripe", "ST", "Mock payment and invoice connection.", false],
];
export const integrations: Integration[] = integrationRows.map(([name, initials, description, connected]) => ({ name, initials, description, connected }));

export const notifications: Notification[] = [
  { id: "n1", title: "New qualified lead", body: "Sarah asked about AC repair in Austin.", time: "2 min ago", read: false },
  { id: "n2", title: "Appointment booked", body: "Mike booked AC installation for Friday.", time: "18 min ago", read: false },
  { id: "n3", title: "AI handoff", body: "James requested a human team member.", time: "1 hr ago", read: true },
];

export const chartData = [
  { day: "May 12", all: 42, ai: 34, human: 8 }, { day: "May 13", all: 56, ai: 44, human: 12 }, { day: "May 14", all: 51, ai: 41, human: 10 }, { day: "May 15", all: 68, ai: 55, human: 13 }, { day: "May 16", all: 61, ai: 50, human: 11 }, { day: "May 17", all: 76, ai: 64, human: 12 }, { day: "May 18", all: 84, ai: 72, human: 12 },
];
