"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isDemoModeAllowed, isSupabaseConfigured, SERVICE_UNAVAILABLE_MESSAGE } from "@/lib/supabase/config";
import { parseUuid } from "@/lib/validation";
import { handleActionDbError } from "@/lib/action-errors";

export async function markNotificationRead(
  notificationId: string,
): Promise<{ ok: boolean; error?: string; persisted?: boolean }> {
  const validNotificationId = parseUuid(notificationId);
  if (!validNotificationId) {
    return { ok: false, error: "Invalid notification ID.", persisted: false };
  }

  if (!isSupabaseConfigured) {
    if (!isDemoModeAllowed) {
      return { ok: false, error: SERVICE_UNAVAILABLE_MESSAGE, persisted: false };
    }
    return { ok: true, persisted: false };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sign in required." };

  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", validNotificationId)
    .eq("user_id", user.id);

  if (error) {
    // Graceful fallback if migration 0003 hasn't been executed yet in Supabase
    if (error.message.includes("notifications") && error.message.includes("schema cache")) {
      return { ok: true, persisted: false };
    }
    return {
      ok: false,
      error: handleActionDbError("markNotificationRead", error, "Could not update notification status. Please try again."),
    };
  }

  revalidatePath("/", "layout");
  revalidatePath("/notifications");
  return { ok: true, persisted: true };
}

export async function markAllNotificationsRead(): Promise<{
  ok: boolean;
  error?: string;
  persisted?: boolean;
}> {
  if (!isSupabaseConfigured) {
    if (!isDemoModeAllowed) {
      return { ok: false, error: SERVICE_UNAVAILABLE_MESSAGE, persisted: false };
    }
    return { ok: true, persisted: false };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sign in required." };

  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("user_id", user.id)
    .eq("is_read", false);

  if (error) {
    if (error.message.includes("notifications") && error.message.includes("schema cache")) {
      return { ok: true, persisted: false };
    }
    return {
      ok: false,
      error: handleActionDbError("markAllNotificationsRead", error, "Could not update notifications. Please try again."),
    };
  }

  revalidatePath("/", "layout");
  revalidatePath("/notifications");
  return { ok: true, persisted: true };
}
