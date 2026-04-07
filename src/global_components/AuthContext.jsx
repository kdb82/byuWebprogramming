import React from "react";
import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { apiRequest } from "../apiRequest";

const AuthContext = createContext();

export const useAuth = () => {
    return useContext(AuthContext);
};

export const AuthProvider = ({ children }) => {
    const [currentUser, setCurrentUser] = useState(null);
    const [authReady, setAuthReady] = useState(false);
    const [notificationsEnabled, setNotificationsEnabled] = useState(true);
    const [notificationPreferences, setNotificationPreferences] = useState({
        recipeShared: true,
        commentAdded: true,
        friendRequests: true,
    });
    const [friendsUnreadCount, setFriendsUnreadCount] = useState(0);
    const [recipesUnreadCount, setRecipesUnreadCount] = useState(0);
    const [commentedRecipeCounts, setCommentedRecipeCounts] = useState({});
    const [friendCommentedCounts, setFriendCommentedCounts] = useState({});
    const [sharedByFriendCounts, setSharedByFriendCounts] = useState({});
    const [bannerNotifications, setBannerNotifications] = useState([]);
    const bannerTimers = useRef(new Map());

    useEffect(() => {
        const loadCurrentUser = async () => {
            try {
                const session = await apiRequest("/api/auth/session", { method: "GET" });
                if (session.authenticated && session.user) {
                    setCurrentUser(session.user);
                } else {
                    setCurrentUser(null);
                }
            } catch (error) {
                console.error("Failed to load auth session:", error);
                setCurrentUser(null);
            } finally {
                setAuthReady(true);
            }
        };
        
        loadCurrentUser();
    }, []);

    useEffect(() => {
        if (!authReady || !currentUser) {
            return;
        }

        const loadNotificationSetting = async () => {
            try {
                const settings = await apiRequest("/api/user/settings", { method: "GET" });
                setNotificationsEnabled(settings.notificationsEnabled !== false);
                setNotificationPreferences({
                    recipeShared: settings?.notificationPreferences?.recipeShared !== false,
                    commentAdded: settings?.notificationPreferences?.commentAdded !== false,
                    friendRequests: settings?.notificationPreferences?.friendRequests !== false,
                });
            } catch (error) {
                console.error("Failed to load notification setting:", error);
                setNotificationsEnabled(true);
                setNotificationPreferences({ recipeShared: true, commentAdded: true, friendRequests: true });
            }
        };

        const loadPendingNotifications = async () => {
            try {
                const pending = await apiRequest("/api/notifications", { method: "GET" });
                if (!Array.isArray(pending) || pending.length === 0) return;

                let rCount = 0;
                let fCount = 0;
                const rCounts = {};
                const fCounts = {};
                const sharedCounts = {};

                for (const n of pending) {
                    if (n.event === "recipe.comment_added") {
                        const rid = n.payload?.recipeId;
                        const isOwner = n.payload?.recipeOwnerId === currentUser.id;
                        if (isOwner) {
                            rCount++;
                            if (rid) rCounts[rid] = (rCounts[rid] || 0) + 1;
                        } else {
                            fCount++;
                            if (rid) fCounts[rid] = (fCounts[rid] || 0) + 1;
                        }
                    } else if (n.event === "recipe.shared" || n.event === "friend.requested") {
                        fCount++;
                        if (n.event === "recipe.shared" && n.payload?.fromUserId) {
                            sharedCounts[n.payload.fromUserId] = (sharedCounts[n.payload.fromUserId] || 0) + 1;
                        }
                    }
                }

                if (rCount > 0) setRecipesUnreadCount((prev) => prev + rCount);
                if (fCount > 0) setFriendsUnreadCount((prev) => prev + fCount);
                if (Object.keys(rCounts).length > 0) {
                    setCommentedRecipeCounts((prev) => {
                        const next = { ...prev };
                        for (const [rid, c] of Object.entries(rCounts)) {
                            next[rid] = (next[rid] || 0) + c;
                        }
                        return next;
                    });
                }
                if (Object.keys(fCounts).length > 0) {
                    setFriendCommentedCounts((prev) => {
                        const next = { ...prev };
                        for (const [rid, c] of Object.entries(fCounts)) {
                            next[rid] = (next[rid] || 0) + c;
                        }
                        return next;
                    });
                }
                if (Object.keys(sharedCounts).length > 0) {
                    setSharedByFriendCounts((prev) => {
                        const next = { ...prev };
                        for (const [fid, c] of Object.entries(sharedCounts)) {
                            next[fid] = (next[fid] || 0) + c;
                        }
                        return next;
                    });
                }
            } catch (error) {
                console.error("Failed to load pending notifications:", error);
            }
        };

        loadNotificationSetting();
        loadPendingNotifications();
    }, [authReady, currentUser]);

    useEffect(() => {
        if (!authReady || !currentUser || !notificationsEnabled) {
            return;
        }

        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        const ws = new WebSocket(wsUrl);

        ws.onmessage = (event) => {
            try {
                const parsed = JSON.parse(event.data || "{}");
                if (!parsed?.event) return;

                // Skip the initial connection acknowledgement
                if (parsed.event === "connected" || parsed.event === "echo") return;

                const canCountEvent = (
                    (parsed.event === "recipe.comment_added" && notificationPreferences.commentAdded !== false)
                    || (parsed.event === "recipe.shared" && notificationPreferences.recipeShared !== false)
                    || (parsed.event === "friend.requested" && notificationPreferences.friendRequests !== false)
                );

                if (canCountEvent) {
                    if (parsed.event === "recipe.comment_added") {
                        const rid = parsed.payload?.recipeId;
                        const isOwner = parsed.payload?.recipeOwnerId === currentUser?.id;
                        if (isOwner) {
                            setRecipesUnreadCount((prev) => prev + 1);
                            if (rid) {
                                setCommentedRecipeCounts((prev) => ({
                                    ...prev, [rid]: (prev[rid] || 0) + 1,
                                }));
                            }
                        } else {
                            setFriendsUnreadCount((prev) => prev + 1);
                            if (rid) {
                                setFriendCommentedCounts((prev) => ({
                                    ...prev, [rid]: (prev[rid] || 0) + 1,
                                }));
                            }
                        }
                    } else {
                        setFriendsUnreadCount((prev) => prev + 1);
                        if (parsed.event === "recipe.shared" && parsed.payload?.fromUserId) {
                            setSharedByFriendCounts((prev) => ({
                                ...prev,
                                [parsed.payload.fromUserId]: (prev[parsed.payload.fromUserId] || 0) + 1,
                            }));
                        }
                    }

                    const messageMap = {
                        "recipe.comment_added": "New comment on a shared recipe",
                        "recipe.shared": "A friend shared a recipe with you",
                        "friend.requested": "New friend request received",
                    };
                    const id = `${parsed.event}-${Date.now()}-${Math.random()}`;
                    const banner = { id, message: messageMap[parsed.event] || parsed.event, type: parsed.event };
                    setBannerNotifications((prev) => [...prev, banner]);

                    const timer = setTimeout(() => {
                        setBannerNotifications((prev) => prev.filter((n) => n.id !== id));
                        bannerTimers.current.delete(id);
                    }, 3500);
                    bannerTimers.current.set(id, timer);
                }
            } catch {
                // Ignore malformed WebSocket payloads
            }
        };

        return () => {
            ws.close();
        };
    }, [authReady, currentUser, notificationsEnabled, notificationPreferences]);

    const register = async(username, email, password) => {
        const user = await apiRequest("/api/auth/register", {
            method: "POST",
            body: JSON.stringify({ username, email, password }),
        });
        setCurrentUser(user);
        setFriendsUnreadCount(0);
        setRecipesUnreadCount(0);
        setCommentedRecipeCounts({});
        setFriendCommentedCounts({});
        setSharedByFriendCounts({});
        console.log("User registered successfully");
        return true;
    };

    const login = async (username, password) => {
        const user = await apiRequest("/api/auth/login", {
            method: "POST",
            body: JSON.stringify({ username, password }),
        });
        setCurrentUser(user);
        setFriendsUnreadCount(0);
        setRecipesUnreadCount(0);
        setCommentedRecipeCounts({});
        setFriendCommentedCounts({});
        setSharedByFriendCounts({});
        console.log("User logged in successfully");
        return true;
    };

    const logout = async () => {
        try {
            await apiRequest("/api/auth/logout", { method: "DELETE" });
        } finally {
            setCurrentUser(null);
            setFriendsUnreadCount(0);
            setRecipesUnreadCount(0);
            setCommentedRecipeCounts({});
            setFriendCommentedCounts({});
            setSharedByFriendCounts({});
            setNotificationsEnabled(true);
            setNotificationPreferences({ recipeShared: true, commentAdded: true, friendRequests: true });
            console.log("User logged out successfully");
        }
    };

    const clearFriendsUnreadCount = () => {
        setFriendsUnreadCount(0);
    };

    const clearRecipesUnreadCount = () => {
        setRecipesUnreadCount(0);
    };

    const clearCommentedRecipeId = useCallback((recipeId) => {
        setCommentedRecipeCounts((prev) => {
            const count = prev[recipeId] || 0;
            if (count > 0) {
                setRecipesUnreadCount((c) => Math.max(0, c - count));
            }
            const next = { ...prev };
            delete next[recipeId];
            return next;
        });
        apiRequest(`/api/notifications/${encodeURIComponent(recipeId)}`, { method: "DELETE" }).catch(() => {});
    }, []);

    const clearFriendCommentedRecipeId = useCallback((recipeId) => {
        setFriendCommentedCounts((prev) => {
            const count = prev[recipeId] || 0;
            if (count > 0) {
                setFriendsUnreadCount((c) => Math.max(0, c - count));
            }
            const next = { ...prev };
            delete next[recipeId];
            return next;
        });
        apiRequest(`/api/notifications/${encodeURIComponent(recipeId)}`, { method: "DELETE" }).catch(() => {});
    }, []);

    const clearSharedByFriend = useCallback((friendId) => {
        setSharedByFriendCounts((prev) => {
            const count = prev[friendId] || 0;
            if (count > 0) {
                setFriendsUnreadCount((c) => Math.max(0, c - count));
            }
            const next = { ...prev };
            delete next[friendId];
            return next;
        });
        apiRequest(`/api/notifications/shared/${encodeURIComponent(friendId)}`, { method: "DELETE" }).catch(() => {});
    }, []);

    const dismissNotification = useCallback((id) => {
        setBannerNotifications((prev) => prev.filter((n) => n.id !== id));
        const timer = bannerTimers.current.get(id);
        if (timer) {
            clearTimeout(timer);
            bannerTimers.current.delete(id);
        }
    }, []);

    const value = {
        currentUser,
        register,
        login,
        logout,
        notificationsEnabled,
        setNotificationsEnabled,
        notificationPreferences,
        setNotificationPreferences,
        friendsUnreadCount,
        clearFriendsUnreadCount,
        recipesUnreadCount,
        clearRecipesUnreadCount,
        commentedRecipeCounts,
        clearCommentedRecipeId,
        friendCommentedCounts,
        clearFriendCommentedRecipeId,
        sharedByFriendCounts,
        clearSharedByFriend,
        bannerNotifications,
        dismissNotification,
        isAuthenticated: currentUser !== null,
        authReady
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

