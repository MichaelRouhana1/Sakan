import { Expo, type ExpoPushMessage } from "expo-server-sdk";
import { loadEnv } from "../../config/env.js";

export type ExpoPushMessageInput = {
  to: string;
  sound?: "default";
  title: string;
  body: string;
  channelId?: string;
  categoryId?: string;
  data?: Record<string, unknown>;
};

export type ExpoPushTicketResult =
  | { status: "ok"; id: string }
  | { status: "error"; message: string; details?: { error?: string } };

export type ExpoPushReceiptResult =
  | { status: "ok" }
  | { status: "error"; message: string; details?: { error?: string } };

export interface ExpoPushTransport {
  isExpoPushToken(token: unknown): boolean;
  sendPushNotificationsAsync(
    messages: ExpoPushMessageInput[],
  ): Promise<ExpoPushTicketResult[]>;
  getPushNotificationReceiptsAsync(
    receiptIds: string[],
  ): Promise<Record<string, ExpoPushReceiptResult>>;
}

export function createDefaultExpoPushTransport(): ExpoPushTransport {
  const expo = new Expo({ accessToken: loadEnv().EXPO_ACCESS_TOKEN });
  return {
    isExpoPushToken(token: unknown) {
      return Expo.isExpoPushToken(token);
    },
    async sendPushNotificationsAsync(messages: ExpoPushMessageInput[]) {
      const results: ExpoPushTicketResult[] = [];
      const chunks = expo.chunkPushNotifications(messages as ExpoPushMessage[]);
      for (const chunk of chunks) {
        const tickets = await expo.sendPushNotificationsAsync(chunk);
        for (const ticket of tickets) {
          if (ticket.status === "ok") {
            results.push({ status: "ok", id: ticket.id });
          } else {
            results.push({
              status: "error",
              message: ticket.message ?? "Expo push ticket error",
              details: ticket.details ? { error: ticket.details.error } : undefined,
            });
          }
        }
      }
      return results;
    },
    async getPushNotificationReceiptsAsync(receiptIds: string[]) {
      const out: Record<string, ExpoPushReceiptResult> = {};
      const chunks = expo.chunkPushNotificationReceiptIds(receiptIds);
      for (const chunk of chunks) {
        const receipts = await expo.getPushNotificationReceiptsAsync(chunk);
        for (const [id, receipt] of Object.entries(receipts)) {
          if (receipt.status === "ok") {
            out[id] = { status: "ok" };
          } else {
            out[id] = {
              status: "error",
              message: receipt.message ?? "Expo push receipt error",
              details: receipt.details
                ? { error: receipt.details.error }
                : undefined,
            };
          }
        }
      }
      return out;
    },
  };
}
