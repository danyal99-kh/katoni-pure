import api from "../api";

export type CustomerNotification = {
  id: number;
  kind: string;
  kind_label: string;
  title: string;
  message: string;
  metadata: Record<string, unknown>;
  is_read: boolean;
  order_id: number | null;
  order_number: string | null;
  created_at: string;
};

export type NotificationListResponse = {
  success: boolean;
  count: number;
  unread_count: number;
  page: number;
  page_size: number;
  next: string | null;
  previous: string | null;
  results: CustomerNotification[];
};

export async function fetchNotifications(params?: {
  page?: number;
  page_size?: number;
  unread?: boolean;
}): Promise<NotificationListResponse> {
  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  if (params?.unread) sp.set("unread", "true");
  const query = sp.toString();
  const { data } = await api.get<NotificationListResponse>(
    `/notifications/${query ? `?${query}` : ""}`
  );
  return data;
}

export async function markNotificationRead(id: number): Promise<{
  success: boolean;
  notification: CustomerNotification;
  unread_count: number;
}> {
  const { data } = await api.post(`/notifications/${id}/read/`);
  return data;
}

export async function markAllNotificationsRead(): Promise<{
  success: boolean;
  updated: number;
  unread_count: number;
}> {
  const { data } = await api.post("/notifications/read-all/");
  return data;
}
