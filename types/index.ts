export type Status =
  "New" | "Qualified" | "Booked" | "Contacted" | "Converted" | "Lost";
export type AppointmentStatus =
  "Confirmed" | "Pending" | "Completed" | "Cancelled";
export type Channel = "WhatsApp" | "Website" | "Instagram" | "Messenger";

export interface Message {
  id: string;
  sender: "customer" | "ai" | "human" | "system";
  text: string;
  time: string;
}
export interface Conversation {
  id: string;
  customerId: string;
  name: string;
  initials: string;
  email: string;
  phone: string;
  location: string;
  service: string;
  leadStatus: Status;
  estimatedValue: number;
  assignee: string;
  summary: string;
  tags: string[];
  preview: string;
  time: string;
  channel: Channel;
  unread: number;
  online: boolean;
  status: "Open" | "Resolved";
  aiActive: boolean;
  messages: Message[];
}
export interface Lead {
  id: string;
  customerId: string;
  name: string;
  email: string;
  phone: string;
  service: string;
  location: string;
  source: string;
  status: Status;
  value: number;
  activity: string;
  assignee: string;
}
export interface Appointment {
  id: string;
  customerId: string;
  serviceId: string;
  customer: string;
  service: string;
  date: string;
  time: string;
  duration: string;
  durationMinutes: number;
  location: string;
  technician: string;
  status: AppointmentStatus;
}
export type ServicePricingType =
  "fixed" | "starting_from" | "per_session" | "per_hour" | "monthly" | "custom";
export interface Service {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  pricingType?: ServicePricingType;
  customPriceLabel?: string;
  duration: string;
  durationMinutes?: number;
  active: boolean;
  bookingEnabled?: boolean;
  bookings: number;
}
export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  location: string;
  conversations: number;
  appointments: number;
  value: number;
  lastContact: string;
  status: "Active" | "Inactive";
}
export interface Integration {
  name: string;
  initials: string;
  description: string;
  connected: boolean;
}
export interface Notification {
  id: string;
  title: string;
  body: string;
  time: string;
  read: boolean;
}
