import React from "react";
import { createContext, useContext, useState, useEffect } from "react";
import { apiRequest } from "../apiRequest";

const AuthContext = createContext();

export const useAuth = () => {
    return useContext(AuthContext);
};

export const AuthProvider = ({ children }) => {
    const [currentUser, setCurrentUser] = useState(null);
    const [authReady, setAuthReady] = useState(false);
    const [notificationsEnabled, setNotificationsEnabled] = useState(true);
    const [friendsUnreadCount, setFriendsUnreadCount] = useState(0);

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
            } catch (error) {
                console.error("Failed to load notification setting:", error);
                setNotificationsEnabled(true);
            }
        };

        loadNotificationSetting();
    }, [authReady, currentUser]);

    useEffect(() => {
        if (!authReady || !currentUser || !notificationsEnabled) {
            return;
        }

        const eventSource = new EventSource("/api/events");
        eventSource.onmessage = (event) => {
            try {
                const parsed = JSON.parse(event.data || "{}");
                if (!parsed?.event) return;
                if (parsed.event === "recipe.comment_added" || parsed.event === "recipe.shared") {
                    setFriendsUnreadCount((prev) => prev + 1);
                }
            } catch {
                // Ignore malformed SSE payloads
            }
        };

        return () => {
            eventSource.close();
        };
    }, [authReady, currentUser, notificationsEnabled]);

    const register = async(username, email, password) => {
        const user = await apiRequest("/api/auth/register", {
            method: "POST",
            body: JSON.stringify({ username, email, password }),
        });
        setCurrentUser(user);
        setFriendsUnreadCount(0);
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
        console.log("User logged in successfully");
        return true;
    };

    const logout = async () => {
        try {
            await apiRequest("/api/auth/logout", { method: "DELETE" });
        } finally {
            setCurrentUser(null);
            setFriendsUnreadCount(0);
            setNotificationsEnabled(true);
            console.log("User logged out successfully");
        }
    };

    const clearFriendsUnreadCount = () => {
        setFriendsUnreadCount(0);
    };

    const value = {
        currentUser,
        register,
        login,
        logout,
        notificationsEnabled,
        setNotificationsEnabled,
        friendsUnreadCount,
        clearFriendsUnreadCount,
        isAuthenticated: currentUser !== null,
        authReady
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

