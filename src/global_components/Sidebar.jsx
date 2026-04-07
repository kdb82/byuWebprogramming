import React, { useState, useEffect } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import "bootstrap-icons/font/bootstrap-icons.css";
import "./Sidebar.css";

export function Sidebar() {
    const { currentUser, logout, isAuthenticated, friendsUnreadCount, recipesUnreadCount } = useAuth();
    const navigate = useNavigate();
    const [profileOpen, setProfileOpen] = useState(false);
    const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 768);
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    const handleLogout = async () => {
        setProfileOpen(false);
        await logout();
        navigate("/login");
    };

    if (!isAuthenticated) return null;

    const userInitial = currentUser?.username?.charAt(0)?.toUpperCase() || "?";

    const navItems = [
        { to: "/pantry", icon: "bi-house-door-fill", label: "Home" },
        { to: "/recipes", icon: "bi-journal-richtext", label: "Recipes", end: true, badge: recipesUnreadCount > 0 ? recipesUnreadCount : null },
        {
            to: "/recipes/friends",
            icon: "bi-people-fill",
            label: "Friends",
            badge: friendsUnreadCount > 0 ? friendsUnreadCount : null,
        },
        { to: "/ai-assistant", icon: "bi-robot", label: "AI Assistant" },
        { to: "/calendar", icon: "bi-calendar3", label: "Planner" },
    ];

    if (isMobile) {
        return (
            <nav className="mobile-footer-nav" aria-label="Primary">
                {navItems.map((item) => (
                    <NavLink key={item.to} to={item.to} className="mobile-nav-item" end={item.end}>
                        <i className={`bi ${item.icon}`}></i>
                        {item.badge ? (
                            <span className="sidebar-badge">{item.badge}</span>
                        ) : null}
                    </NavLink>
                ))}
                <div className="mobile-nav-item mobile-profile-trigger">
                    <button
                        type="button"
                        className="mobile-profile-btn"
                        onClick={() => setProfileOpen(!profileOpen)}
                        aria-expanded={profileOpen}
                    >
                        <span className="sidebar-user-initial">{userInitial}</span>
                    </button>
                    {profileOpen && (
                        <div className="sidebar-dropdown mobile-dropdown">
                            <NavLink to="/settings" className="sidebar-dropdown-item" onClick={() => setProfileOpen(false)}>
                                <i className="bi bi-gear"></i> Settings
                            </NavLink>
                            <button type="button" className="sidebar-dropdown-item" onClick={handleLogout}>
                                <i className="bi bi-box-arrow-right"></i> Logout
                            </button>
                        </div>
                    )}
                </div>
            </nav>
        );
    }

    return (
        <aside className="sidebar" aria-label="Primary navigation">
            <div className="sidebar-brand">
                <span className="sidebar-brand-icon">P</span>
                <span className="sidebar-brand-text">PantryPal</span>
            </div>
            <hr className="sidebar-divider" />
            <nav className="sidebar-nav">
                <ul className="sidebar-nav-list">
                    {navItems.map((item) => (
                        <li key={item.to}>
                            <NavLink to={item.to} className="sidebar-nav-link" end={item.end}>
                                <i className={`bi ${item.icon}`}></i>
                                <span>{item.label}</span>
                                {item.badge ? (
                                    <span className="sidebar-badge">{item.badge}</span>
                                ) : null}
                            </NavLink>
                        </li>
                    ))}
                </ul>
            </nav>
            <hr className="sidebar-divider" />
            <div className="sidebar-profile">
                <button
                    type="button"
                    className="sidebar-profile-btn"
                    onClick={() => setProfileOpen(!profileOpen)}
                    aria-expanded={profileOpen}
                >
                    <span className="sidebar-user-initial">{userInitial}</span>
                    <span className="sidebar-username">{currentUser?.username}</span>
                    <i className={`bi bi-chevron-${profileOpen ? "up" : "down"} sidebar-chevron`}></i>
                </button>
                {profileOpen && (
                    <div className="sidebar-dropdown">
                        <NavLink to="/settings" className="sidebar-dropdown-item" onClick={() => setProfileOpen(false)}>
                            <i className="bi bi-gear"></i> Settings
                        </NavLink>
                        <button type="button" className="sidebar-dropdown-item" onClick={handleLogout}>
                            <i className="bi bi-box-arrow-right"></i> Logout
                        </button>
                    </div>
                )}
            </div>
        </aside>
    );
}
