// Local in-app notifications for actions the user performs in this browser.
// Nothing here simulates live cricket alerts or talks to a backend.

const STORAGE_KEY = 'criciq.notifications.v1';
const MAX_NOTIFICATIONS = 30;

const isNotification = (value) =>
  Boolean(
    value &&
      typeof value === 'object' &&
      typeof value.id === 'string' &&
      typeof value.title === 'string' &&
      typeof value.description === 'string' &&
      typeof value.createdAt === 'string',
  );

export function loadNotifications() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isNotification).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

function persist(list) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Storage can be unavailable (private mode, quota). The in-memory list still works.
  }
  return list;
}

const newId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `n-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

export function addNotification(list, { title, description, kind = 'info' }) {
  const entry = {
    id: newId(),
    title,
    description,
    kind,
    read: false,
    createdAt: new Date().toISOString(),
  };
  return persist([entry, ...list].slice(0, MAX_NOTIFICATIONS));
}

export const markNotificationRead = (list, id) =>
  persist(list.map((item) => (item.id === id ? { ...item, read: true } : item)));

export const markAllNotificationsRead = (list) =>
  persist(list.map((item) => (item.read ? item : { ...item, read: true })));

export const clearNotificationList = () => persist([]);

export const notificationStorageKey = STORAGE_KEY;
