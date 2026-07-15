"use client";
import { create } from "zustand";
import { appointments, conversations, customers, leads, notifications, serviceCatalog } from "@/data/mock";
import type { Appointment, Conversation, Customer, Lead, Notification, Service } from "@/types";

interface AppState {
  mobileOpen: boolean; settingsDirty: boolean; backendConnected: boolean; activeOrganizationId: string|null; selectedConversation: string; conversations: Conversation[]; customers: Customer[]; leads: Lead[]; appointments: Appointment[]; services: Service[]; notifications: Notification[];
  hydrateBackend: (data:{organizationId:string;conversations:Conversation[];customers:Customer[];leads:Lead[];appointments:Appointment[];services:Service[];notifications:Notification[]})=>void; clearTenantState:()=>void;
  addCustomer:(customer:Customer)=>void;updateCustomer:(id:string,data:Partial<Customer>)=>void;deleteCustomer:(id:string)=>void;
  setMobileOpen: (open: boolean) => void; selectConversation: (id: string) => void; sendMessage: (id: string, text: string) => void;
  addMessage: (id: string, sender: "customer" | "ai" | "human" | "system", text: string) => void;
  addConversation: (conversation: Conversation) => void;
  setSettingsDirty: (dirty: boolean) => void; updateConversation: (id: string, data: Partial<Conversation>) => void;
  addLead: (lead: Lead) => void; updateLead: (id: string, data: Partial<Lead>) => void; deleteLead: (id: string) => void;
  addAppointment: (appointment: Appointment) => void; updateAppointment: (id: string, data: Partial<Appointment>) => void;
  addService: (service: Service) => void; updateService: (id: string, data: Partial<Service>) => void; deleteService: (id: string) => void;
  toggleIntegrationNotice: () => void;
}

export const useAppStore = create<AppState>()((set) => ({
  mobileOpen: false, settingsDirty: false, backendConnected:false,activeOrganizationId:null,selectedConversation: "c1", conversations, customers, leads, appointments, services: serviceCatalog, notifications,
  hydrateBackend:(data)=>set({backendConnected:true,activeOrganizationId:data.organizationId,conversations:data.conversations,customers:data.customers,leads:data.leads,appointments:data.appointments,services:data.services,notifications:data.notifications,selectedConversation:data.conversations[0]?.id??""}),
  clearTenantState:()=>set({backendConnected:false,activeOrganizationId:null,conversations:[],customers:[],leads:[],appointments:[],services:[],notifications:[],selectedConversation:""}),
  addCustomer:(customer)=>set(state=>({customers:[customer,...state.customers]})),updateCustomer:(id,data)=>set(state=>({customers:state.customers.map(customer=>customer.id===id?{...customer,...data}:customer)})),deleteCustomer:(id)=>set(state=>({customers:state.customers.filter(customer=>customer.id!==id)})),
  setMobileOpen: (mobileOpen) => set({ mobileOpen }), selectConversation: (selectedConversation) => set({ selectedConversation }),
  setSettingsDirty: (settingsDirty) => set({ settingsDirty }), updateConversation: (id, data) => set((state) => ({ conversations: state.conversations.map((conversation) => conversation.id === id ? { ...conversation, ...data } : conversation) })),
  sendMessage: (id, text) => set((state) => ({ conversations: state.conversations.map((conversation) => conversation.id === id ? { ...conversation, preview: text, messages: [...conversation.messages, { id: crypto.randomUUID(), sender: "human", text, time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) }] } : conversation) })),
  addMessage: (id, sender, text) => set((state) => ({ conversations: state.conversations.map((conversation) => conversation.id === id ? { ...conversation, messages: [...conversation.messages, { id: crypto.randomUUID(), sender, text, time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) }] } : conversation) })),
  addConversation: (conversation) => set((state) => ({ conversations: [conversation, ...state.conversations], selectedConversation: conversation.id })),
  addLead: (lead) => set((state) => ({ leads: [lead, ...state.leads] })), updateLead: (id, data) => set((state) => ({ leads: state.leads.map((lead) => lead.id === id ? { ...lead, ...data } : lead) })), deleteLead: (id) => set((state) => ({ leads: state.leads.filter((lead) => lead.id !== id) })),
  addAppointment: (appointment) => set((state) => ({ appointments: [appointment, ...state.appointments] })), updateAppointment: (id, data) => set((state) => ({ appointments: state.appointments.map((appointment) => appointment.id === id ? { ...appointment, ...data } : appointment) })),
  addService: (service) => set((state) => ({ services: [service, ...state.services] })), updateService: (id, data) => set((state) => ({ services: state.services.map((service) => service.id === id ? { ...service, ...data } : service) })), deleteService: (id) => set((state) => ({ services: state.services.filter((service) => service.id !== id) })),
  toggleIntegrationNotice: () => undefined,
}));
