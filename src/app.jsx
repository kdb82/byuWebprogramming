import React from "react";
import "./global.css";
import { BrowserRouter, Routes, Route, useNavigate } from "react-router-dom";
import { Login } from "./login/login";
import { Register } from "./register/register";
import { Pantry } from "./pantry/pantry";
import { FriendsRecipes, Recipes } from "./recipes/recipes";
import { Calendar } from "./calendar/calendar";
import { AILanding } from "./aiLanding/ailanding";
import { Settings } from "./settings/settings";
import { ProtectedRoute } from "./global_components/ProtectedRoute";
import { useAuth } from "./global_components/AuthContext";
import { Sidebar } from "./global_components/Sidebar";
import { NotificationBanner } from "./global_components/NotificationBanner";

function AppContent() {
	const { isAuthenticated } = useAuth();

	return (
		<div className={`app ${isAuthenticated ? "app-with-sidebar" : ""}`}>
			{isAuthenticated && <NotificationBanner />}
			{isAuthenticated && <Sidebar />}

			<div className="app-main">
				<Routes>
					<Route path="/login" element={<Login />} />
					<Route path="/" element={<ProtectedRoute><Pantry /></ProtectedRoute>} />
					<Route path="/recipes" element={<ProtectedRoute><Recipes /></ProtectedRoute>} />
					<Route path="/recipes/friends" element={<ProtectedRoute><FriendsRecipes /></ProtectedRoute>} />
					<Route path="/register" element={<Register />} />
					<Route path="/pantry" element={<ProtectedRoute><Pantry /></ProtectedRoute>} />
					<Route path="/calendar" element={<ProtectedRoute><Calendar /></ProtectedRoute>} />
					<Route path="/ai-assistant" element={<ProtectedRoute><AILanding /></ProtectedRoute>} />
					<Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
				</Routes>

				<footer className="app-footer">
					<div className="container">
						<p className="built-by">Built by Kaden Bradshaw</p>
						<p className="github-link">
							<a
								href="https://github.com/kdb82/StartupPantryPal"
								target="_blank"
								rel="noreferrer"
							>View on GitHub</a>
						</p>
						<p className="copyright">&copy; 2026 PantryPal</p>
					</div>
				</footer>
			</div>
		</div>
	);
}

export default function App() {
	return (
		<BrowserRouter>
			<AppContent />
		</BrowserRouter>
	);
}