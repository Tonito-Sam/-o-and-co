import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { getSupabaseClient } from "@/lib/supabase";
import { toast } from "sonner";

type NotificationRow = {
  id: string;
  title: string;
  body: string | null;
  url: string | null;
  read_at: string | null;
  created_at: string;
};

export const Route = createFileRoute("/notifications")({
  head: () => ({ meta: [{ title: "Notifications — WorkspaceOS" }] }),
  component: Notifications,
});

function Notifications() {
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError("Workspace notifications are not configured.");
      setLoading(false);
      return;
    }
    const { data: userResult, error: userError } = await supabase.auth.getUser();
    if (userError || !userResult.user) {
      setError(userError?.message ?? "Sign in to view your notifications.");
      setLoading(false);
      return;
    }
    const { data, error: queryError } = await supabase
      .from("notifications")
      .select("id,title,body,url,read_at,created_at")
      .eq("profile_id", userResult.user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (queryError) {
      setError(queryError.message);
      toast.error(`Could not load notifications: ${queryError.message}`);
    } else {
      setNotifications((data ?? []) as NotificationRow[]);
      setError("");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const markRead = async (notification: NotificationRow) => {
    if (notification.read_at) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const readAt = new Date().toISOString();
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ read_at: readAt })
      .eq("id", notification.id);
    if (updateError) {
      toast.error(`Could not mark notification as read: ${updateError.message}`);
      return;
    }
    setNotifications((current) =>
      current.map((item) => item.id === notification.id ? { ...item, read_at: readAt } : item),
    );
  };

  const markAllRead = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { data: userResult, error: userError } = await supabase.auth.getUser();
    if (userError || !userResult.user) {
      toast.error(userError?.message ?? "Sign in to update notifications.");
      return;
    }
    setUpdating(true);
    const readAt = new Date().toISOString();
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ read_at: readAt })
      .eq("profile_id", userResult.user.id)
      .is("read_at", null);
    setUpdating(false);
    if (updateError) {
      toast.error(`Could not mark notifications as read: ${updateError.message}`);
      return;
    }
    setNotifications((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? readAt })));
  };

  const unreadCount = notifications.filter((notification) => !notification.read_at).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        eyebrow="WorkspaceOS"
        title="Notifications"
        description="Invoice and booking updates for your workspace."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadNotifications()}
              disabled={loading}
              aria-label="Refresh notifications"
            >
              <RefreshCw className={`mr-2 size-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void markAllRead()}
              disabled={updating || unreadCount === 0}
            >
              <CheckCheck className="mr-2 size-4" />
              Mark all read
            </Button>
          </div>
        }
      />

      {error ? (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <section className="overflow-hidden rounded-xl border bg-card">
        {loading ? (
          <p className="p-6 text-sm text-muted-foreground">Loading notifications…</p>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center">
            <Bell className="size-6 text-muted-foreground" />
            <p className="font-medium">You’re all caught up</p>
            <p className="text-sm text-muted-foreground">New invoice and booking updates will appear here.</p>
          </div>
        ) : (
          <ul className="divide-y">
            {notifications.map((notification) => (
              <li key={notification.id}>
                <div className={`flex gap-3 p-4 ${notification.read_at ? "" : "bg-brand/5"}`}>
                  {!notification.read_at ? <span className="mt-2 size-2 shrink-0 rounded-full bg-brand" /> : <span className="mt-2 size-2 shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{notification.title}</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                      {notification.body ?? "You have a new workspace update."}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {new Date(notification.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-start gap-2">
                    {notification.url ? (
                      <Button asChild size="sm" variant="outline" onClick={() => void markRead(notification)}>
                        <Link to={notification.url}>Open</Link>
                      </Button>
                    ) : !notification.read_at ? (
                      <Button size="sm" variant="ghost" onClick={() => void markRead(notification)}>
                        Mark read
                      </Button>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
