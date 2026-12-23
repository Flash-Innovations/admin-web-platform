export const notificationService = {
  /**
   * SuperAdmin B2C backend does not expose /api/notification; toasts run locally.
   */
  async getNotifications() {
    return [];
  }
};
