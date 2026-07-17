export type AnalyticsRange = "today" | "7d" | "30d" | "90d" | "all";

export interface BusinessAnalytics {
  range: AnalyticsRange;
  start: string;
  end: string;
  conversations: { total: number; aiHandled: number; humanTakeover: number; needsAttention: number };
  messages: { total: number; aiMessages: number; humanMessages: number };
  averageResponseSeconds: number;
  leads: { total: number; qualified: number; booked: number; converted: number; bySource: Record<string, number> };
  appointments: { total: number; byAva: number; completed: number; cancelled: number; upcoming: number };
  revenue: {
    estimatedTotal: number;
    byAva: number;
    completedTotal: number;
    /** Confirmed/completed appointments whose service has no price — shown as "estimate unavailable", never guessed. */
    unpricedAppointments: number;
    byService: Record<string, number>;
    bySource: Record<string, number>;
  };
  widget: { visitors: number; chatsStarted: number };
  events: Record<string, number>;
}

export interface ConversationQuality {
  range: AnalyticsRange;
  totalConversations: number;
  /** Percent of resolved conversations that Ava handled without human takeover; null when no data. */
  aiResolutionRate: number | null;
  humanTakeoverRate: number | null;
  averageMessagesPerConversation: number;
  /** Percent of conversations that resulted in an Ava-booked appointment; null when no data. */
  bookingConversionRate: number | null;
}
