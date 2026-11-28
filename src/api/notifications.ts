import { apiClient } from './client';

export interface NotificationItem {
  id: number;
  ticket_id: number | null;
  message: string;
  is_read: boolean;
  created_at: string | null;
}

export interface NotificationsListResponse {
  total: number;
  unread_count: number;
  notifications: NotificationItem[];
}

export async function getNotifications(
  onlyUnread = false,
  limit = 200
): Promise<NotificationsListResponse> {
  const { data } = await apiClient.get<unknown>('/notifications/', {
    params: { only_unread: onlyUnread, limit },
  });

  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const rawList = Array.isArray(obj.notifications) ? obj.notifications : [];
    const notifications: NotificationItem[] = rawList
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: Number(item.id),
        ticket_id:
          item.ticket_id === null || item.ticket_id === undefined
            ? null
            : Number(item.ticket_id),
        message: String(item.message ?? ''),
        is_read: Boolean(item.is_read),
        created_at: typeof item.created_at === 'string' ? item.created_at : null,
      }))
      .filter((n) => Number.isInteger(n.id) && n.id > 0);

    const unreadCount =
      typeof obj.unread_count === 'number'
        ? obj.unread_count
        : notifications.filter((n) => !n.is_read).length;

    const total =
      typeof obj.total === 'number' ? obj.total : notifications.length;

    return { total, unread_count: unreadCount, notifications };
  }

  return { total: 0, unread_count: 0, notifications: [] };
}

export async function markNotificationAsRead(notificationId: number): Promise<void> {
  await apiClient.patch(`/notifications/${notificationId}/read`);
}

export async function markAllNotificationsAsRead(): Promise<void> {
  await apiClient.patch('/notifications/read-all');
}