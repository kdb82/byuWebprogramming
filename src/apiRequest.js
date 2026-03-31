export async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || data.msg || `Request failed: ${response.status}`);
    error.status = response.status;
    throw error;
  }

  return data;
}

export function getUserSettings() {
  return apiRequest("/api/user/settings");
}

export function updateUserSettings(payload) {
  return apiRequest("/api/user/settings", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function getPendingFriendRequests() {
  return apiRequest("/api/friends/requests");
}
