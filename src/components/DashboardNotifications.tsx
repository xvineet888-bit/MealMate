"use client";

import { useCallback, useEffect, useState } from "react";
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

export default function DashboardNotifications({ userId }: { userId: string }) {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) {
      setError("Notifications are unavailable right now.");
      setLoading(false);
      return;
    }

    const { data, error: queryError } = await supabase
      .from("notifications")
      .select("id,type,title,message,booking_id,is_read,created_at")
      .order("created_at", { ascending: false })
      .limit(20);

    if (queryError) {
      setError("Notifications could not be loaded.");
    } else {
      setItems((data || []) as NotificationRow[]);
      setError("");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();

    const supabase = createClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`dashboard-notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const incoming = payload.new as NotificationRow;
          setItems((current) =>
            current.some((item) => item.id === incoming.id)
              ? current
              : [incoming, ...current].slice(0, 20)
          );
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load, userId]);

  const unreadCount = items.filter((item) => !item.is_read).length;

  async function markRead(id: string) {
    const supabase = createClient();
    if (!supabase) return;

    const { error: updateError } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id);

    if (updateError) {
      setError("Could not mark this notification as read.");
      return;
    }

    setItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, is_read: true } : item
      )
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
      setError("Could not mark notifications as read.");
      return;
    }

    setItems((current) => current.map((item) => ({ ...item, is_read: true })));
  }

  return (
    <section className="dashboard-block premium-dashboard-notifications" aria-label="Notifications">
      <div
        className="block-title-row"
        style={{ alignItems: "center", justifyContent: "space-between", gap: 12 }}
      >
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 9,
            border: 0,
            padding: 0,
            background: "transparent",
            color: "inherit",
            font: "inherit",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          <span>Notifications</span><span aria-hidden="true" className="notification-chevron">{expanded ? "\u2303" : "\u2304"}</span>
          {unreadCount > 0 && (
            <span
              aria-label={`${unreadCount} unread notifications`}
              style={{
                display: "inline-flex",
                minWidth: 22,
                height: 22,
                padding: "0 7px",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 999,
                background: "#d9572c",
                color: "#fff",
                fontSize: 12,
                fontWeight: 800,
              }}
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
        {unreadCount > 0 && (
          <button
            type="button"
            className="mini-action"
            onClick={markAllRead}
          >
            Mark all read
          </button>
        )}
      </div>

      {expanded && (
        <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
          {error && <p className="muted" role="status">{error}</p>}
          {loading ? (
            <p className="muted">Loading notifications…</p>
          ) : items.length === 0 ? (
            <p className="muted">You're all caught up. No notifications yet.</p>
          ) : (
            items.map((item) => (
              <article
                key={item.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 12,
                  padding: 12,
                  borderRadius: 10,
                  border: "1px solid var(--border, #e5e7eb)",
                  background: item.is_read ? "transparent" : "rgba(217,87,44,.09)",
                }}
              >
                <div style={{ display: "grid", gap: 4 }}>
                  <b style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    {!item.is_read && (
                      <span
                        aria-hidden="true"
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          background: "#d9572c",
                          display: "inline-block",
                          flex: "0 0 auto",
                        }}
                      />
                    )}
                    {item.title}
                  </b>
                  <span className="muted">{item.message}</span>
                  <small className="muted">
                    {new Date(item.created_at).toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </small>
                </div>
                {!item.is_read && (
                  <button
                    type="button"
                    className="mini-action"
                    onClick={() => void markRead(item.id)}
                  >
                    Mark read
                  </button>
                )}
              </article>
            ))
          )}
        </div>
      )}
    </section>
  );
}
