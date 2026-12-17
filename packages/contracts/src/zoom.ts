export interface ZoomConnectionSettings {
  enabled: boolean; mode: "BASIC" | "CLOUD"; configured: boolean; apiConfigured: boolean;
  encryptionReady: boolean; accountId: string; clientId: string; hostId: string;
  hasClientSecret: boolean; hasWebhookSecret: boolean;
}
export interface ZoomConnectionUpdate {
  enabled: boolean; mode: "BASIC" | "CLOUD"; accountId: string; clientId: string;
  hostId: string; clientSecret: string; webhookSecret: string;
}
export interface ZoomSessionRoom { meetingId: string; joinUrl: string | null }
