import type { Appointment, Message } from "@/types";
export interface SendMessageInput { recipientId: string; message: string }
export interface SendMessageResult { id: string; status: "queued" | "sent" }
export interface TimeSlot { start: string; end: string }
export interface AvailabilityInput { date: string; serviceId: string }
export interface MessagingProvider { sendMessage(input: SendMessageInput): Promise<SendMessageResult> }
export interface CalendarProvider { getAvailability(input: AvailabilityInput): Promise<TimeSlot[]>; createAppointment(input: Omit<Appointment, "id">): Promise<Appointment> }
export interface AIProvider { respond(messages: Message[]): Promise<string> }
export interface CRMProvider { syncLead(leadId: string): Promise<{ synced: boolean }> }
export interface BillingProvider { createCheckout(planId: string): Promise<{ checkoutUrl: string }> }
export type WhatsAppProvider = MessagingProvider;
export type SMSProvider = MessagingProvider;
