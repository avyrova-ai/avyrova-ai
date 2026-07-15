export type Status = "New" | "Qualified" | "Contacted" | "Converted" | "Lost";
export type AppointmentStatus = "Confirmed" | "Pending" | "Completed" | "Cancelled";
export type Channel = "WhatsApp" | "Website" | "Instagram" | "Messenger";

export interface Message { id: string; sender: "customer" | "ai" | "human" | "system"; text: string; time: string }
export interface Conversation { id: string; name: string; initials: string; preview: string; time: string; channel: Channel; unread: number; online: boolean; status: "Open" | "Resolved"; messages: Message[] }
export interface Lead { id: string; name: string; email: string; phone: string; service: string; location: string; source: string; status: Status; value: number; activity: string; assignee: string }
export interface Appointment { id: string; customer: string; service: string; date: string; time: string; duration: string; location: string; technician: string; status: AppointmentStatus }
export interface Service { id: string; name: string; category: string; description: string; price: number; duration: string; active: boolean; bookings: number }
export interface Customer { id: string; name: string; email: string; phone: string; location: string; conversations: number; appointments: number; value: number; lastContact: string; status: "Active" | "Inactive" }
export interface Integration { name: string; initials: string; description: string; connected: boolean }
export interface Notification { id: string; title: string; body: string; time: string; read: boolean }

