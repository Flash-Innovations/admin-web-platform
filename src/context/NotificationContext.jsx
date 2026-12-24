import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { useAuth } from "./AuthContext";

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const authContext = useAuth();
  const isAuthenticated = authContext?.isAuthenticated ?? false;

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toasts, setToasts] = useState([]);

  // Load read notification IDs from localStorage
  const getReadIds = useCallback(() => {
    try {
      const saved = localStorage.getItem("sips_read_notification_ids");
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  }, []);

  const saveReadIds = useCallback((ids) => {
    try {
      localStorage.setItem("sips_read_notification_ids", JSON.stringify(ids));
    } catch (e) {
      console.error("Could not save read notification IDs:", e);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    setNotifications([]);
    setLoading(false);
  }, []);

  useEffect(() => {
    setNotifications([]);
    setLoading(false);
  }, [isAuthenticated]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAsRead = useCallback((id) => {
    const readIds = getReadIds();
    if (!readIds.includes(id)) {
      const updated = [...readIds, id];
      saveReadIds(updated);
    }
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  }, [getReadIds, saveReadIds]);

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => {
      const allIds = prev.map((n) => n.id);
      saveReadIds(allIds);
      return prev.map((n) => ({ ...n, read: true }));
    });
  }, [saveReadIds]);

  const addToast = useCallback((msgOrObj, fallbackType = "success", fallbackDuration = 4000) => {
    let message = "";
    let title = "";
    let type = fallbackType;
    let duration = fallbackDuration;

    if (typeof msgOrObj === "object" && msgOrObj !== null) {
      message = typeof msgOrObj.message === "string" ? msgOrObj.message : (msgOrObj.message ? String(msgOrObj.message) : "");
      title = typeof msgOrObj.title === "string" ? msgOrObj.title : "";
      type = msgOrObj.type || fallbackType;
      duration = typeof msgOrObj.duration === "number" ? msgOrObj.duration : fallbackDuration;
    } else {
      message = String(msgOrObj || "");
    }

    const id = "toast_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7);
    setToasts((prev) => [...prev.slice(-4), { id, title, message, type }]);
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
    return id;
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showSuccess = useCallback((message, duration = 4000) => addToast(message, "success", duration), [addToast]);
  const showError = useCallback((message, duration = 5000) => addToast(message, "error", duration), [addToast]);
  const showWarning = useCallback((message, duration = 4500) => addToast(message, "warning", duration), [addToast]);
  const showInfo = useCallback((message, duration = 4000) => addToast(message, "info", duration), [addToast]);
  const showNotification = useCallback((msgOrObj, type = "info", duration = 4000) => {
    if (typeof msgOrObj === "object" && msgOrObj !== null) {
      return addToast(msgOrObj.message || String(msgOrObj), msgOrObj.type || type, msgOrObj.duration || duration);
    }
    return addToast(String(msgOrObj), type, duration);
  }, [addToast]);

  const addNotification = useCallback((typeOrObj, message, duration) => {
    if (typeof typeOrObj === "object" && typeOrObj !== null) {
      return addToast(typeOrObj);
    }
    return addToast(message, typeOrObj || "info", duration);
  }, [addToast]);

  const contextValue = useMemo(() => ({
    notifications,
    unreadCount,
    loading,
    refreshNotifications: loadNotifications,
    markAsRead,
    markAllAsRead,
    toasts,
    addToast,
    removeToast,
    showSuccess,
    showError,
    showWarning,
    showInfo,
    showNotification,
    addNotification
  }), [
    notifications,
    unreadCount,
    loading,
    loadNotifications,
    markAsRead,
    markAllAsRead,
    toasts,
    addToast,
    removeToast,
    showSuccess,
    showError,
    showWarning,
    showInfo,
    showNotification,
    addNotification
  ]);

  return (
    <NotificationContext.Provider value={contextValue}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error("useNotifications must be used within NotificationProvider");
  }
  return ctx;
}
