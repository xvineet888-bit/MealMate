"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type NotificationRow = {
  id: string;
  type: string;
  title: string;
  message: string;
  booking_id: string | null;
  is_read: boolean;
  created_at: string;
};

export default function NotificationBell({ userId }: { userId: string }) {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const loadNotifications = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) {
      setError("Notifications are temporarily unavailable.");
      setLoading(false);
      return;
    }

    const { data, error: queryError } = await supabase
      .from("notifications")
      .select("id,type,title,message,booking_id,is_read,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);

    if (queryError) setError("Could not load notifications.");
    else {
      setItems((data || []) as NotificationRow[]);
      setError("");
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void loadNotifications();

    const supabase = createClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`header-notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => void loadNotifications()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadNotifications, userId]);

  useEffect(() => {
    function closeOnOutsideClick(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  const unreadCount = items.filter((item) => !item.is_read).length;

  async function markRead(id: string) {
    const supabase = createClient();
    if (!supabase) return;
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id)
      .eq("user_id", userId);

    if (updateError) {
      setError("Could not update this notification.");
      return;
    }
    setItems((current) =>
      current.map((item) => item.id === id ? { ...item, is_read: true } : item)
    );
  }

  async function markAllRead() {
    const supabase = createClient();
    if (!supabase) return;
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false);

    if (updateError) {
      setError("Could not update notifications.");
      return;
    }
    setItems((current) => current.map((item) => ({ ...item, is_read: true })));
  }

  return (
    <div className="premium-notifications" ref={rootRef} style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
        style={{
          position: "relative", display: "inline-flex", alignItems: "center",
          justifyContent: "center", width: 40, height: 40, borderRadius: 999,
          border: "1px solid var(--border, #403832)", background: "#24211e",
          color: "#f5f1eb", cursor: "pointer", fontSize: 20,
        }}
      >
        <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>
        {unreadCount > 0 && (
          <span style={{
            position: "absolute", top: -5, right: -5, minWidth: 19, height: 19,
            padding: "0 5px", borderRadius: 999, background: "#d9572c", color: "#ffffff",
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            fontSize: 10, fontWeight: 800, border: "2px solid #24211e",
          }}>{unreadCount > 99 ? "99+" : unreadCount}</span>
        )}
      </button>

      {open && (
        <div style={{
          position: "absolute", top: "calc(100% + 12px)", right: 0, zIndex: 1000,
          width: "min(360px, calc(100vw - 28px))", maxHeight: 440, overflowY: "auto",
          background: "#24211e", color: "#f5f1eb", border: "1px solid #403832",
          borderRadius: 14, boxShadow: "0 16px 45px rgba(0,0,0,.16)", padding: 14,
        }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
            <strong>Notifications</strong>
            {unreadCount > 0 && (
              <button type="button" onClick={() => void markAllRead()} style={{ border: 0, background: "transparent", color: "#ff9868", cursor: "pointer", fontSize: 12, fontWeight: 700 }}>
                Mark all read
              </button>
            )}
          </div>
          {error && <p role="status" style={{ color: "#ffab95", fontSize: 13 }}>{error}</p>}
          {loading ? <p style={{ color: "#b0aaa2", fontSize: 13 }}>Loading notifications…</p> : items.length === 0 ? (
            <p style={{ color: "#b0aaa2", fontSize: 13, padding: "12px 2px" }}>You're all caught up. No notifications yet.</p>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (!item.is_read) void markRead(item.id);
                    setOpen(false);
                    if (item.booking_id) router.push(`/dashboard?tab=bookings`);
                    else router.push("/dashboard");
                  }}
                  style={{ textAlign: "left", display: "grid", gap: 5, width: "100%", padding: 11,
                    borderRadius: 10, border: "1px solid #403832", cursor: "pointer",
                    background: item.is_read ? "#24211e" : "#35271f", color: "#f5f1eb" }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 7, fontWeight: 750, fontSize: 13 }}>
                    {!item.is_read && <span style={{ width: 8, height: 8, borderRadius: 99, background: "#d9572c", flex: "0 0 auto" }} />}
                    {item.title}
                  </span>
                  <span style={{ fontSize: 12, lineHeight: 1.45, color: "#c9c0b7" }}>{item.message}</span>
                  <span style={{ fontSize: 11, color: "#a69d94" }}>{new Date(item.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
                </button>
              ))}
            </div>
          )}
          <button type="button" onClick={() => { setOpen(false); router.push("/dashboard"); }} style={{ width: "100%", marginTop: 10, padding: 9, border: 0, borderRadius: 8, background: "#352b24", color: "#f5f1eb", fontWeight: 700, cursor: "pointer" }}>
            Open dashboard
          </button>
        </div>
      )}
    </div>
  );
}
