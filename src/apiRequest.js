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

export function getFriends() {
  return apiRequest("/api/friends");
}

export function sendFriendRequest(username) {
  return apiRequest("/api/friends/request", {
    method: "POST",
    body: JSON.stringify({ username }),
  });
}

export function acceptFriendRequest(friendId) {
  return apiRequest(`/api/friends/${friendId}/accept`, {
    method: "PUT",
  });
}

export function rejectFriendRequest(friendId) {
  return apiRequest(`/api/friends/${friendId}/reject`, {
    method: "DELETE",
  });
}

export function updateRecipeSharing(recipeId, sharedWith) {
  return apiRequest(`/api/recipes/${recipeId}/sharing`, {
    method: "PUT",
    body: JSON.stringify({ sharedWith }),
  });
}

export function getRecipeComments(recipeId) {
  return apiRequest(`/api/recipes/${recipeId}/comments`);
}

export function postRecipeComment(recipeId, payload) {
  return apiRequest(`/api/recipes/${recipeId}/comments`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
