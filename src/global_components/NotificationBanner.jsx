import React from "react";
import "./NotificationBanner.css";
import { useAuth } from "./AuthContext";

export function NotificationBanner() {
    const { bannerNotifications, dismissNotification } = useAuth();

    if (!bannerNotifications || bannerNotifications.length === 0) return null;

    return (
        <div className="notification-banner-container" aria-live="polite">
            {bannerNotifications.map((notif) => (
                <div key={notif.id} className="notification-banner" role="alert">
                    <span className="notification-banner-message">{notif.message}</span>
                    <button
                        type="button"
                        className="notification-banner-dismiss"
                        onClick={() => dismissNotification(notif.id)}
                        aria-label="Dismiss notification"
                    >
                        <i className="bi bi-x"></i>
                    </button>
                </div>
            ))}
        </div>
    );
}
