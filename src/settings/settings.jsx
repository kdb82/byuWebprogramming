import React, { useEffect, useMemo, useState } from "react";
import "../global.css";
import {
  getFriends,
  getUserSettings,
  updateUserSettings,
} from "../apiRequest";
import { useAuth } from "../global_components/AuthContext";

export function Settings() {
  const {
    authReady,
    isAuthenticated,
    setNotificationsEnabled: setGlobalNotificationsEnabled,
    setNotificationPreferences: setGlobalNotificationPreferences,
  } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [notificationPreferences, setNotificationPreferences] = useState({
    recipeShared: true,
    commentAdded: true,
    friendRequests: true,
  });
  const [defaultAutoShare, setDefaultAutoShare] = useState(false);
  const [friends, setFriends] = useState([]);
  const [selectedFriendIds, setSelectedFriendIds] = useState([]);

  useEffect(() => {
    if (!authReady || !isAuthenticated) {
      return;
    }

    const loadSettings = async () => {
      try {
        setLoading(true);
        setError("");

        const [settingsResponse, friendsResponse] = await Promise.all([
          getUserSettings(),
          getFriends(),
        ]);

        const settings = settingsResponse || {};
        const privacyRules = settings.privacyRules || {};
        const notifications = settings.notificationPreferences || {};

        setNotificationsEnabled(settings.notificationsEnabled !== false);
        setNotificationPreferences({
          recipeShared: notifications.recipeShared !== false,
          commentAdded: notifications.commentAdded !== false,
          friendRequests: notifications.friendRequests !== false,
        });
        setDefaultAutoShare(Boolean(privacyRules.defaultAutoShare));
        setSelectedFriendIds(
          Array.isArray(privacyRules.autoShareFriendIds)
            ? privacyRules.autoShareFriendIds
            : []
        );
        setFriends(Array.isArray(friendsResponse.friends) ? friendsResponse.friends : []);
      } catch (loadError) {
        setError(loadError.message || "Failed to load settings");
      } finally {
        setLoading(false);
      }
    };

    loadSettings();
  }, [authReady, isAuthenticated]);

  const friendOptions = useMemo(
    () => friends.map((friend) => ({ id: friend.id, label: friend.username || friend.email })),
    [friends]
  );

  const toggleFriendSelection = (friendId) => {
    setSelectedFriendIds((prev) =>
      prev.includes(friendId)
        ? prev.filter((id) => id !== friendId)
        : [...prev, friendId]
    );
  };

  const toggleNotificationPreference = (key) => {
    setNotificationPreferences((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError("");
      setSuccess("");

      await updateUserSettings({
        notificationsEnabled,
        notificationPreferences,
        privacyRules: {
          defaultAutoShare,
          autoShareFriendIds: selectedFriendIds,
        },
      });

      setGlobalNotificationsEnabled(notificationsEnabled);
      setGlobalNotificationPreferences(notificationPreferences);

      setSuccess("Settings saved");
    } catch (saveError) {
      setError(saveError.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-settings">
      <main id="main-content">
        <div className="container">
          <h2>Settings</h2>

          <section className="placeholder-card" aria-labelledby="notifications-settings-title">
            <h3 id="notifications-settings-title">Notification Preferences</h3>
            <label className="checkbox-text">
              <input
                type="checkbox"
                checked={notificationsEnabled}
                onChange={(event) => setNotificationsEnabled(event.target.checked)}
              />{" "}
              Enable realtime websocket notifications
            </label>

            <ul className="api-results" aria-label="Notification event preferences" style={{ marginTop: "0.75rem" }}>
              <li>
                <label>
                  <input
                    type="checkbox"
                    checked={notificationPreferences.recipeShared}
                    onChange={() => toggleNotificationPreference("recipeShared")}
                    disabled={!notificationsEnabled}
                  />{" "}
                  Notify when friends share recipes with me
                </label>
              </li>
              <li>
                <label>
                  <input
                    type="checkbox"
                    checked={notificationPreferences.commentAdded}
                    onChange={() => toggleNotificationPreference("commentAdded")}
                    disabled={!notificationsEnabled}
                  />{" "}
                  Notify on new comments in shared recipes
                </label>
              </li>
              <li>
                <label>
                  <input
                    type="checkbox"
                    checked={notificationPreferences.friendRequests}
                    onChange={() => toggleNotificationPreference("friendRequests")}
                    disabled={!notificationsEnabled}
                  />{" "}
                  Notify on incoming friend requests
                </label>
              </li>
            </ul>
          </section>

          <section className="placeholder-card" aria-labelledby="privacy-settings-title">
            <h3 id="privacy-settings-title">Privacy and Auto-sharing</h3>
            <label className="checkbox-text">
              <input
                type="checkbox"
                checked={defaultAutoShare}
                onChange={(event) => setDefaultAutoShare(event.target.checked)}
              />{" "}
              Auto-share newly saved recipes
            </label>

            <p className="muted" style={{ marginTop: "0.75rem" }}>
              Choose friends who can automatically receive your newly saved recipes.
            </p>

            <ul className="api-results" aria-label="Auto-share friends list">
              {friendOptions.length === 0 ? (
                <li className="muted">No friends yet. Add friends from the Friends page.</li>
              ) : (
                friendOptions.map((friend) => (
                  <li key={friend.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={selectedFriendIds.includes(friend.id)}
                        onChange={() => toggleFriendSelection(friend.id)}
                      />{" "}
                      {friend.label}
                    </label>
                  </li>
                ))
              )}
            </ul>
          </section>

          <div className="form-actions" style={{ maxWidth: "420px" }}>
            <button type="button" onClick={handleSave} disabled={saving || loading}>
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>

          {loading && <p className="muted" role="status">Loading settings...</p>}
          {error && <p className="error-message" role="alert">{error}</p>}
          {success && <p className="success-message" role="status">{success}</p>}
        </div>
      </main>
    </div>
  );
}
