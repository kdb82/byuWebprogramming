const cookieParser = require("cookie-parser");
const bcrypt = require("bcryptjs");
const express = require("express");
const path = require("path");
const uuid = require("uuid");
const { WebSocketServer } = require("ws");
const { getDb } = require("./db");
const app = express();
const port = process.argv.length > 2 ? process.argv[2] : 4000;
const userConnections = new Map();

const authCookieName = "token";
const authCookieMaxAgeMs = 1000 * 60 * 60 * 24 * 2;

app.use(express.json());
app.use(cookieParser());
app.use(express.static("public"));

const defaultNotificationPreferences = {
	recipeShared: true,
	commentAdded: true,
	friendRequests: true,
};

const notificationEventPreferenceMap = {
	"recipe.shared": "recipeShared",
	"recipe.comment_added": "commentAdded",
	"friend.requested": "friendRequests",
};

function normalizeUserSettings(userId, settings = {}) {
	return {
		userId,
		privacyRules: {
			defaultAutoShare: Boolean(settings?.privacyRules?.defaultAutoShare),
			autoShareFriendIds: Array.isArray(settings?.privacyRules?.autoShareFriendIds)
				? settings.privacyRules.autoShareFriendIds
				: [],
		},
		notificationsEnabled: settings.notificationsEnabled !== false,
		notificationPreferences: {
			...defaultNotificationPreferences,
			...(settings.notificationPreferences || {}),
		},
	};
}

app.locals.notifyUser = async (userId, message) => {
	const sockets = userConnections.get(userId);
	if (!sockets || sockets.size === 0) {
		return false;
	}

	const payload = JSON.stringify(message);
	for (const ws of sockets) {
		if (ws.readyState === 1) {
			ws.send(payload);
		}
	}

	return true;
};

app.use(async (req, res, next) => {
	const authToken = req.cookies[authCookieName];

	if (authToken) {
		const db = await getDb();
		const session = await db.collection("sessions").findOne({ token: authToken });
		if (session) {
			req.user = await db.collection("users").findOne({ id: session.userId });
		}
	}
	next();
});

function requireAuth(req, res, next) {
	if (!req.user) {
		return res.status(401).send({ message: "Unauthorized" });
	}
	next();
}

function setAuthCookie(res, token) {
	res.cookie(authCookieName, token, {
		maxAge: authCookieMaxAgeMs,
		secure: process.env.NODE_ENV === "production",
		httpOnly: true,
		sameSite: "strict",
	});
}

app.post("/api/auth/register", async (req, res) => {
	const { email, username, password } = req.body;

	if (!email || !username || !password) {
		return res
			.status(400)
			.send({ message: "Email, username and password are required" });
	}

	const db = await getDb();
	const usersCollection = db.collection("users");

	if (await usersCollection.findOne({ email })) {
		return res.status(400).send({ message: "Email already exists" });
	}

	if (await usersCollection.findOne({ username })) {
		return res.status(400).send({ message: "Username already exists" });
	}

	const passwordHash = await bcrypt.hash(password, 10);
	const userId = uuid.v4();

	const user = {
		id: userId,
		email,
		username,
		passwordHash,
	};

	await usersCollection.insertOne(user);

	const authToken = uuid.v4();
	const sessionsCollection = db.collection("sessions");
	await sessionsCollection.insertOne({ token: authToken, userId });

	setAuthCookie(res, authToken);
	res
		.status(201)
		.send({ id: user.id, email: user.email, username: user.username });
});

app.post("/api/auth/login", async (req, res) => {
	const { username, password } = req.body;

	if (!username || !password) {
		return res
			.status(400)
			.send({ message: "Username and password are required" });
	}

	const db = await getDb();
	const usersCollection = db.collection("users");
	const user = await usersCollection.findOne({ username });

	if (!user) {
		return res.status(401).send({ message: "Invalid username or password" });
	}

	const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
	if (!isPasswordValid) {
		return res.status(401).send({ message: "Invalid username or password" });
	}

	const authToken = uuid.v4();
	const sessionsCollection = db.collection("sessions");
	await sessionsCollection.insertOne({ token: authToken, userId: user.id });

	setAuthCookie(res, authToken);
	res
		.status(200)
		.send({ id: user.id, email: user.email, username: user.username });
});

app.delete("/api/auth/logout", async (req, res) => {
    const authToken = req.cookies[authCookieName];

    if (authToken) {
        const db = await getDb();
        await db.collection("sessions").deleteOne({ token: authToken });
    }
	res.clearCookie(authCookieName, {
		secure: process.env.NODE_ENV === "production",
		httpOnly: true,
		sameSite: "strict",
	});
    res.status(200).send({ message: "Logged out successfully" });
});

app.get("/api/auth/session", (req, res) => {
	if (!req.user) {
		return res.send({ authenticated: false });
	}

	res.send({
		authenticated: true,
		user: {
			id: req.user.id,
			email: req.user.email,
			username: req.user.username,
		},
	});
});

app.get("/api/user/me", requireAuth, (req, res) => {
    res.send({
        id: req.user.id,
        email: req.user.email,
        username: req.user.username,
    });
});

async function getOrCreateUserSettings(userId) {
	const db = await getDb();
	const settingsCollection = db.collection("userSettings");
	const defaults = normalizeUserSettings(userId);
	const existing = await settingsCollection.findOne({ userId }, { projection: { _id: 0 } });
	if (existing) {
		const normalized = normalizeUserSettings(userId, existing);
		if (JSON.stringify(existing) !== JSON.stringify(normalized)) {
			await settingsCollection.updateOne({ userId }, { $set: normalized }, { upsert: true });
		}
		return normalized;
	}
	await settingsCollection.insertOne(defaults);
	return defaults;
}

function isEventEnabledInSettings(settings, event) {
	if (!settings || settings.notificationsEnabled === false) {
		return false;
	}

	const preferenceKey = notificationEventPreferenceMap[event];
	if (!preferenceKey) {
		return true;
	}

	const preferences = settings.notificationPreferences || defaultNotificationPreferences;
	return preferences[preferenceKey] !== false;
}

async function emitIfEnabled(userId, event, payload) {
	if (!userId) {
		return false;
	}

	const settings = await getOrCreateUserSettings(userId);
	if (!isEventEnabledInSettings(settings, event)) {
		return false;
	}

	const notifier = app.locals.notifyUser;
	let delivered = false;
	if (typeof notifier === "function") {
		delivered = await notifier(userId, { event, payload });
	}

	// If not delivered (user offline), persist so they see it on next login
	if (!delivered) {
		try {
			const db = await getDb();
			await db.collection("pending_notifications").insertOne({
				userId,
				event,
				payload,
				createdAt: new Date().toISOString(),
			});
		} catch (err) {
			console.error("Failed to persist notification:", err);
		}
	}

	return delivered;
}

app.get("/api/user/settings", requireAuth, async (req, res) => {
	const settings = await getOrCreateUserSettings(req.user.id);
	res.send(settings);
});

// --- Pending notifications ---
app.get("/api/notifications", requireAuth, async (req, res) => {
	const db = await getDb();
	const pending = await db.collection("pending_notifications")
		.find({ userId: req.user.id })
		.sort({ createdAt: 1 })
		.toArray();

	// Delete all fetched notifications immediately so they only load once
	if (pending.length > 0) {
		const ids = pending.map((n) => n._id);
		await db.collection("pending_notifications").deleteMany({ _id: { $in: ids } });
	}

	res.send(pending.map((n) => ({ event: n.event, payload: n.payload })));
});

app.delete("/api/notifications/:recipeId", requireAuth, async (req, res) => {
	const { recipeId } = req.params;
	const db = await getDb();
	await db.collection("pending_notifications").deleteMany({
		userId: req.user.id,
		event: "recipe.comment_added",
		"payload.recipeId": recipeId,
	});
	res.send({ ok: true });
});

app.delete("/api/notifications/shared/:friendId", requireAuth, async (req, res) => {
	const { friendId } = req.params;
	const db = await getDb();
	await db.collection("pending_notifications").deleteMany({
		userId: req.user.id,
		event: "recipe.shared",
		"payload.fromUserId": friendId,
	});
	res.send({ ok: true });
});

app.put("/api/user/settings", requireAuth, async (req, res) => {
	const { privacyRules, notificationsEnabled, notificationPreferences } = req.body || {};
	if (privacyRules && (!privacyRules || typeof privacyRules !== "object" || !Array.isArray(privacyRules.autoShareFriendIds))) {
		return res.status(400).send({ message: "privacyRules must include autoShareFriendIds array" });
	}
	if (notificationsEnabled !== undefined && typeof notificationsEnabled !== "boolean") {
		return res.status(400).send({ message: "notificationsEnabled must be a boolean" });
	}
	if (notificationPreferences !== undefined) {
		if (!notificationPreferences || typeof notificationPreferences !== "object") {
			return res.status(400).send({ message: "notificationPreferences must be an object" });
		}
		const allowedKeys = Object.keys(defaultNotificationPreferences);
		const invalidPreference = Object.keys(notificationPreferences).find((key) => (
			!allowedKeys.includes(key) || typeof notificationPreferences[key] !== "boolean"
		));
		if (invalidPreference) {
			return res.status(400).send({ message: "notificationPreferences contains invalid keys or values" });
		}
	}
	if (privacyRules?.autoShareFriendIds) {
		const db = await getDb();
		const friendships = await db.collection("friendships").find({
			status: "accepted",
			$or: [
				{ userId: req.user.id, friendId: { $in: privacyRules.autoShareFriendIds } },
				{ friendId: req.user.id, userId: { $in: privacyRules.autoShareFriendIds } }
			]
		}).toArray();
		const acceptedFriendIds = new Set(friendships.map((f) => (f.userId === req.user.id ? f.friendId : f.userId)));
		const hasInvalidId = privacyRules.autoShareFriendIds.some((id) => !acceptedFriendIds.has(id));
		if (hasInvalidId) {
			return res.status(400).send({ message: "autoShareFriendIds can only include accepted friends" });
		}
	}
	const settings = await getOrCreateUserSettings(req.user.id);
	const merged = {
		...settings,
		...(privacyRules ? { privacyRules: { ...settings.privacyRules, ...privacyRules } } : {}),
		...(notificationsEnabled !== undefined ? { notificationsEnabled } : {}),
		...(notificationPreferences ? { notificationPreferences: { ...settings.notificationPreferences, ...notificationPreferences } } : {}),
	};
	const db = await getDb();
	await db.collection("userSettings").updateOne({ userId: req.user.id }, { $set: merged }, { upsert: true });
	res.send({ settings: merged });
});

/* -----------Pantry endpoints --------------*/

const defaultCategories = [
    "protein",
    "vegetables",
    "fruits",
    "grains",
    "dairy",
    "staples",
    "other"
]

async function getOrCreatePantry(userId) {
	const db = await getDb();
	const pantryCollection = db.collection("pantries");
	const existing = await pantryCollection.findOne({ userId });

	if (existing) {
		return existing;
	}

	const pantry = {
		userId,
		items: [],
		categories: [...defaultCategories],
	};

	await pantryCollection.insertOne(pantry);
	return pantry;
}

app.get("/api/pantry", requireAuth, async (req, res) => {
	const pantry = await getOrCreatePantry(req.user.id);
	res.send({ items: pantry.items, categories: pantry.categories });
});

app.put("/api/pantry", requireAuth, async (req, res) => {
    const { items } = req.body;
    if (!Array.isArray(items)) {
        return res.status(400).send({ message: "Items must be an array" });
    }

	const db = await getDb();
	const pantryCollection = db.collection("pantries");
	await pantryCollection.updateOne(
		{ userId: req.user.id },
		{ $set: { items }, $setOnInsert: { categories: [...defaultCategories] } },
		{ upsert: true }
	);

	const pantry = await getOrCreatePantry(req.user.id);
	res.send({ items: pantry.items, categories: pantry.categories });
});

app.put("/api/pantry/categories", requireAuth, async (req, res) => {
    const { categories } = req.body;
    if (!Array.isArray(categories)) {
        return res.status(400).send({ message: "Categories must be an array" });
    }
    const normalized = [...new Set(
        categories
		.map((c) => String(c).trim().toLowerCase())
        .filter(Boolean)
    )];

	const db = await getDb();
	const pantryCollection = db.collection("pantries");
	await pantryCollection.updateOne(
		{ userId: req.user.id },
		{ $set: { categories: normalized }, $setOnInsert: { items: [] } },
		{ upsert: true }
	);

	const pantry = await getOrCreatePantry(req.user.id);
	res.send({ items: pantry.items, categories: pantry.categories });
});

/* -----------Recipe endpoints --------------*/
app.get("/api/recipes", requireAuth, async (req, res) => {
	const db = await getDb();
	const recipes = await db
		.collection("recipes")
		.find({ userId: req.user.id })
		.project({ _id: 0, userId: 0 })
		.toArray();
	res.send(recipes);
});

app.post("/api/recipes", requireAuth, async (req, res) => {
	const {
		recipeId,
		recipeName,
		recipeTime,
		recipeDescription,
		recipeIngredients,
		recipeSteps,
		sourceRecipeId,
		sourceSharedBy,
	} = req.body || {};

	if (!recipeId || !recipeName) {
		return res.status(400).send({ message: "recipeId and recipeName are required" });
	}

	const normalizedId = String(recipeId);
	const settings = await getOrCreateUserSettings(req.user.id);
	let autoSharedFriendIds = [];

	if (settings?.privacyRules?.defaultAutoShare && Array.isArray(settings?.privacyRules?.autoShareFriendIds)) {
		const configuredIds = settings.privacyRules.autoShareFriendIds;
		if (configuredIds.length) {
			const db = await getDb();
			const friendships = await db.collection("friendships").find({
				status: "accepted",
				$or: [
					{ userId: req.user.id, friendId: { $in: configuredIds } },
					{ friendId: req.user.id, userId: { $in: configuredIds } },
				],
			}).toArray();

			autoSharedFriendIds = friendships.map((friendship) => (
				friendship.userId === req.user.id ? friendship.friendId : friendship.userId
			));
		}
	}

	const recipe = {
		userId: req.user.id,
		recipeId: normalizedId,
		name: String(recipeName),
		time: recipeTime ?? null,
		description: recipeDescription ?? "",
		ingredients: Array.isArray(recipeIngredients) ? recipeIngredients : [],
		steps: Array.isArray(recipeSteps) ? recipeSteps : [],
		savedAt: new Date().toISOString(),
		sharedWith: autoSharedFriendIds,
		isAutoShared: Boolean(settings?.privacyRules?.defaultAutoShare && autoSharedFriendIds.length > 0),
		sourceRecipeId: sourceRecipeId ? String(sourceRecipeId) : null,
		sourceSharedBy: sourceSharedBy ? String(sourceSharedBy) : null,
	};

	const db = await getDb();
	await db.collection("recipes").updateOne(
		{ userId: req.user.id, recipeId: normalizedId },
		{ $set: recipe },
		{ upsert: true }
	);

	if (Array.isArray(autoSharedFriendIds) && autoSharedFriendIds.length > 0) {
		await Promise.all(autoSharedFriendIds.map((friendId) => emitIfEnabled(friendId, "recipe.shared", {
			recipeId: normalizedId,
			recipeName: recipe.name,
			fromUserId: req.user.id,
			fromUsername: req.user.username,
			sharedAt: recipe.savedAt,
		})));
	}

	const { userId: _ignoredUserId, ...recipeResponse } = recipe;
	res.status(201).send({ recipe: recipeResponse });
});

app.delete("/api/recipes/:id", requireAuth, async (req, res) => {
	const { id } = req.params;
	const db = await getDb();
	const result = await db
		.collection("recipes")
		.deleteOne({ userId: req.user.id, recipeId: String(id) });

	if (!result.deletedCount) {
		return res.status(404).send({ message: "Recipe not found" });
	}

	res.send({ message: "Recipe deleted" });
});

app.put("/api/recipes/:id/sharing", requireAuth, async (req, res) => {
	const { id } = req.params;
	const { sharedWith } = req.body;

	if (!Array.isArray(sharedWith)) {
		return res.status(400).send({ message: "sharedWith must be an array of user IDs" });
	}

	const db = await getDb();
	const recipe = await db.collection("recipes").findOne({ userId: req.user.id, recipeId: String(id) });

	if (!recipe) {
		return res.status(404).send({ message: "Recipe not found" });
	}

	if (sharedWith.length) {
		const friendships = await db.collection("friendships").find({
			status: "accepted",
			$or: [
				{ userId: req.user.id, friendId: { $in: sharedWith } },
				{ friendId: req.user.id, userId: { $in: sharedWith } },
			],
		}).toArray();

		const acceptedFriendIds = new Set(
			friendships.map((f) => (f.userId === req.user.id ? f.friendId : f.userId))
		);
		const hasInvalidId = sharedWith.some((friendId) => !acceptedFriendIds.has(friendId));
		if (hasInvalidId) {
			return res.status(400).send({ message: "sharedWith can only include accepted friends" });
		}
	}

	await db.collection("recipes").updateOne(
		{ userId: req.user.id, recipeId: String(id) },
		{ $set: { sharedWith } }
	);

	const newlySharedWith = sharedWith.filter((friendId) => !(recipe.sharedWith || []).includes(friendId));
	if (newlySharedWith.length > 0) {
		await Promise.all(newlySharedWith.map((friendId) => emitIfEnabled(friendId, "recipe.shared", {
			recipeId: String(id),
			recipeName: recipe.name,
			fromUserId: req.user.id,
			fromUsername: req.user.username,
			sharedAt: new Date().toISOString(),
		})));
	}

	res.send({ message: "Recipe sharing updated" });
});

/* -----------Friend Recipes & Comments endpoints --------------*/

app.get("/api/friends/:friendId/recipes", requireAuth, async (req, res) => {
	const { friendId } = req.params;
	const db = await getDb();

	// Get the viewer's own recipe IDs so we can filter out duplicates
	const ownRecipes = await db.collection("recipes")
		.find({ userId: req.user.id }, { projection: { recipeId: 1, sourceRecipeId: 1 } })
		.toArray();
	const ownRecipeIds = new Set(ownRecipes.map((r) => r.recipeId));
	const ownSourceIds = new Set(ownRecipes.map((r) => r.sourceRecipeId).filter(Boolean));

	const recipes = await db
		.collection("recipes")
		.find({ userId: friendId, sharedWith: req.user.id })
		.project({ _id: 0, userId: 0 })
		.toArray();

	// Filter out recipes that are copies of ones the viewer owns (or vice versa)
	const filtered = recipes.filter((r) => {
		// If the viewer owns the original this was copied from
		if (r.sourceRecipeId && ownRecipeIds.has(r.sourceRecipeId)) return false;
		// If the viewer already saved a copy of this recipe
		if (ownSourceIds.has(r.recipeId)) return false;
		return true;
	});

	res.send(filtered);
});

app.post("/api/recipes/:id/comments", requireAuth, async (req, res) => {
	const { id } = req.params;
	const { text, parentCommentId } = req.body;

	if (!text || typeof text !== "string") {
		return res.status(400).send({ message: "Comment text is required" });
	}

	const db = await getDb();
	const recipe = await db.collection("recipes").findOne({
		recipeId: String(id),
		$or: [
			{ userId: req.user.id },
			{ sharedWith: req.user.id },
		],
	}, { projection: { userId: 1, sharedWith: 1 } });

	if (!recipe) {
		return res.status(404).send({ message: "Recipe not found or access denied" });
	}

	const comment = {
		recipeId: id,
		recipeOwnerId: recipe.userId,
		userId: req.user.id,
		text,
		parentCommentId: parentCommentId || null,
		createdAt: new Date().toISOString(),
	};

	const result = await db.collection("comments").insertOne(comment);
	const notifyPayload = {
		recipeId: String(id),
		commentId: String(result.insertedId),
		fromUserId: req.user.id,
		recipeOwnerId: recipe.userId,
	};

	// Notify the owner if the commenter is not the owner
	let notifyOwner = false;
	if (recipe?.userId && recipe.userId !== req.user.id) {
		notifyOwner = await emitIfEnabled(recipe.userId, "recipe.comment_added", notifyPayload);
	}

	// Notify shared friends (excluding the commenter and the owner who was already notified)
	const sharedWith = Array.isArray(recipe.sharedWith) ? recipe.sharedWith : [];
	const friendsToNotify = sharedWith.filter((fid) => fid !== req.user.id && fid !== recipe.userId);
	await Promise.all(friendsToNotify.map((fid) => emitIfEnabled(fid, "recipe.comment_added", notifyPayload)));

	res.status(201).send({ comment: { ...comment, _id: result.insertedId }, notifyOwner });
});

app.get("/api/recipes/:id/comments", requireAuth, async (req, res) => {
	const { id } = req.params;
	const db = await getDb();
	const recipe = await db.collection("recipes").findOne({
		recipeId: String(id),
		$or: [
			{ userId: req.user.id },
			{ sharedWith: req.user.id },
		],
	}, { projection: { userId: 1 } });

	if (!recipe) {
		return res.status(404).send({ message: "Recipe not found or access denied" });
	}

	const comments = await db
		.collection("comments")
		.find({
			recipeId: id,
			$or: [
				{ recipeOwnerId: recipe.userId },
				{ recipeOwnerId: { $exists: false } },
			],
		})
		.sort({ createdAt: 1 })
		.toArray();

	const commenterIds = [...new Set(comments.map((comment) => comment.userId).filter(Boolean))];
	const users = commenterIds.length
		? await db
			.collection("users")
			.find({ id: { $in: commenterIds } })
			.project({ _id: 0, id: 1, username: 1 })
			.toArray()
		: [];

	const usernameById = users.reduce((acc, user) => {
		acc[user.id] = user.username;
		return acc;
	}, {});

	const enrichedComments = comments.map((comment) => ({
		...comment,
		_id: String(comment._id),
		authorUsername: usernameById[comment.userId] || null,
	}));

	res.send({ comments: enrichedComments });
});

// SSE endpoint removed — replaced by WebSocket (see bottom of file)

/* -----------Friend Management endpoints --------------*/

app.get("/api/friends", requireAuth, async (req, res) => {
	const db = await getDb();
	const friendships = await db
		.collection("friendships")
		.find({
			$or: [
				{ userId: req.user.id, status: "accepted" },
				{ friendId: req.user.id, status: "accepted" }
			]
		})
		.toArray();

	const friendIds = friendships.map(f => f.userId === req.user.id ? f.friendId : f.userId);
	const friends = await db
		.collection("users")
		.find({ id: { $in: friendIds } })
		.project({ _id: 0, passwordHash: 0 })
		.toArray();

	res.send({ friends });
});

app.get("/api/friends/requests", requireAuth, async (req, res) => {
	const db = await getDb();
	const incomingRequests = await db
		.collection("friendships")
		.find({ friendId: req.user.id, status: "pending" })
		.toArray();

	const requesterIds = incomingRequests.map((f) => f.userId);
	const requesters = await db
		.collection("users")
		.find({ id: { $in: requesterIds } })
		.project({ _id: 0, id: 1, username: 1, email: 1 })
		.toArray();

	res.send({ requests: requesters });
});

app.post("/api/friends/request", requireAuth, async (req, res) => {
	const { username } = req.body;

	if (!username) {
		return res.status(400).send({ message: "Username is required" });
	}

	const db = await getDb();
	const targetUser = await db.collection("users").findOne({ username });

	if (!targetUser) {
		return res.status(404).send({ message: "User not found" });
	}

	if (targetUser.id === req.user.id) {
		return res.status(400).send({ message: "Cannot add yourself as a friend" });
	}

	const existing = await db.collection("friendships").findOne({
		$or: [
			{ userId: req.user.id, friendId: targetUser.id },
			{ userId: targetUser.id, friendId: req.user.id }
		]
	});

	if (existing) {
		return res.status(400).send({ message: "Friend request already exists" });
	}

	await db.collection("friendships").insertOne({
		userId: req.user.id,
		friendId: targetUser.id,
		status: "pending",
		createdAt: new Date().toISOString()
	});

	await emitIfEnabled(targetUser.id, "friend.requested", {
		fromUserId: req.user.id,
		fromUsername: req.user.username,
		requestedAt: new Date().toISOString(),
	});

	res.status(201).send({ message: "Friend request sent" });
});

app.put("/api/friends/:friendId/accept", requireAuth, async (req, res) => {
	const { friendId } = req.params;
	const db = await getDb();
	
	const friendship = await db.collection("friendships").findOne({
		userId: friendId,
		friendId: req.user.id,
		status: "pending"
	});

	if (!friendship) {
		return res.status(404).send({ message: "Friend request not found" });
	}

	await db.collection("friendships").updateOne(
		{ _id: friendship._id },
		{ $set: { status: "accepted" } }
	);

	res.status(200).send({ message: "Friend request accepted" });
});

app.delete("/api/friends/:friendId/reject", requireAuth, async (req, res) => {
	const { friendId } = req.params;
	const db = await getDb();

	await db.collection("friendships").deleteOne({
		userId: friendId,
		friendId: req.user.id,
		status: "pending"
	});

	res.status(200).send({ message: "Friend request rejected" });
});

app.get("/api/shopping-list", requireAuth, async (req, res) => {
	const db = await getDb();
	const doc = await db
		.collection("shoppingLists")
		.findOne({ userId: req.user.id }, { projection: { _id: 0, items: 1 } });
	res.send({ items: doc?.items ?? [] });
});

app.put("/api/shopping-list", requireAuth, async (req, res) => {
	const { items } = req.body || {};
	if (!Array.isArray(items)) {
		return res.status(400).send({ message: "items must be an array" });
	}

	const db = await getDb();
	await db.collection("shoppingLists").updateOne(
		{ userId: req.user.id },
		{ $set: { userId: req.user.id, items } },
		{ upsert: true }
	);

	res.send({ items });
});

app.get("/api/meal-plan", requireAuth, async (req, res) => {
	const db = await getDb();
	const doc = await db
		.collection("mealPlans")
		.findOne({ userId: req.user.id }, { projection: { _id: 0, plan: 1 } });
	res.send({ plan: doc?.plan ?? {} });
});

app.put("/api/meal-plan", requireAuth, async (req, res) => {
	const { plan } = req.body || {};
	if (!plan || typeof plan !== "object" || Array.isArray(plan)) {
		return res.status(400).send({ message: "plan must be an object" });
	}

	const db = await getDb();
	await db.collection("mealPlans").updateOne(
		{ userId: req.user.id },
		{ $set: { userId: req.user.id, plan } },
		{ upsert: true }
	);

	res.send({ plan });
});

app.get("/api/friends/activity", requireAuth, async (req, res) => {
	const db = await getDb();
	const recipes = await db
		.collection("recipes")
		.find({ sharedWith: req.user.id })
		.project({ _id: 0, recipeId: 1, name: 1, userId: 1, savedAt: 1 })
		.sort({ savedAt: -1 })
		.limit(10)
		.toArray();

	if (recipes.length === 0) {
		return res.send({ items: [] });
	}

	const ownerIds = [...new Set(recipes.map((recipe) => recipe.userId).filter(Boolean))];
	const owners = await db
		.collection("users")
		.find({ id: { $in: ownerIds } })
		.project({ _id: 0, id: 1, username: 1 })
		.toArray();
	const ownerNameById = owners.reduce((acc, owner) => {
		acc[owner.id] = owner.username;
		return acc;
	}, {});

	const items = recipes.map((recipe, index) => ({
		id: `activity_${recipe.recipeId}_${index}`,
		message: `${ownerNameById[recipe.userId] || "A friend"} saved "${recipe.name}"`,
		timestamp: recipe.savedAt ? new Date(recipe.savedAt).toLocaleTimeString() : new Date().toLocaleTimeString(),
	}));

	res.send({ items });
});

app.get("/api/friends/recipes", requireAuth, async (req, res) => {
	const db = await getDb();
	const recipes = await db
		.collection("recipes")
		.find({ sharedWith: req.user.id })
		.project({ _id: 0 })
		.sort({ savedAt: -1 })
		.toArray();

	if (recipes.length === 0) {
		return res.send({ items: [] });
	}

	const ownerIds = [...new Set(recipes.map((recipe) => recipe.userId).filter(Boolean))];
	const owners = await db
		.collection("users")
		.find({ id: { $in: ownerIds } })
		.project({ _id: 0, id: 1, username: 1 })
		.toArray();
	const ownerNameById = owners.reduce((acc, owner) => {
		acc[owner.id] = owner.username;
		return acc;
	}, {});

	const items = recipes.map((recipe) => {
		const { userId, ...recipeData } = recipe;
		return {
			...recipeData,
			sharedBy: ownerNameById[userId] || "Friend",
		};
	});

	res.send({ items });
});

app.post("/api/ai/chat", requireAuth, async (req, res) => {
	const apiKey = process.env.OPENROUTER_API_KEY;
	if (!apiKey) {
		return res.status(500).send({ message: "OpenRouter API key not configured" });
	}

	try {
		const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
			method: "POST",
			headers: {
				Authorization: `Bearer ${apiKey}`,
				"Content-Type": "application/json",
				"HTTP-Referer": "https://startup.pantrypal.click",
				"X-Title": "PantryPal",
			},
			body: JSON.stringify(req.body || {}),
		});

		const text = await response.text();
		res.status(response.status).type("application/json").send(text);
	} catch (error) {
		console.error("Error in /api/ai/chat:", error);
		res.status(500).send({ message: "AI request failed" });
	}
});

// SPA fallback for client-side routes (e.g. /recipes, /pantry)
app.get(/^\/(?!api(?:\/|$)).*/, (req, res) => {
	return res.sendFile(path.join(__dirname, "public", "index.html"));
});

const server = app.listen(port, () => {
	console.log(`Startup service running on port ${port}`);
});

// --- WebSocket server ---
const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", async (req, socket, head) => {
	// Parse the auth cookie from the upgrade request
	const cookies = {};
	(req.headers.cookie || "").split(";").forEach((c) => {
		const [name, ...rest] = c.trim().split("=");
		if (name) cookies[name] = rest.join("=");
	});

	const authToken = cookies[authCookieName];
	if (!authToken) {
		socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
		socket.destroy();
		return;
	}

	try {
		const db = await getDb();
		const session = await db.collection("sessions").findOne({ token: authToken });
		if (!session) {
			socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
			socket.destroy();
			return;
		}

		const user = await db.collection("users").findOne({ id: session.userId });
		if (!user) {
			socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
			socket.destroy();
			return;
		}

		wss.handleUpgrade(req, socket, head, (ws) => {
			ws.userId = user.id;
			wss.emit("connection", ws, req);
		});
	} catch {
		socket.write("HTTP/1.1 500 Internal Server Error\r\n\r\n");
		socket.destroy();
	}
});

wss.on("connection", (ws) => {
	const userId = ws.userId;

	// Track this connection
	const sockets = userConnections.get(userId) || new Set();
	sockets.add(ws);
	userConnections.set(userId, sockets);

	// Send a welcome message so the client knows the connection is live
	ws.send(JSON.stringify({ event: "connected", payload: { message: "WebSocket connected" } }));

	// Keep-alive ping every 30 seconds
	const pingInterval = setInterval(() => {
		if (ws.readyState === 1) {
			ws.ping();
		}
	}, 30000);

	ws.on("message", (data) => {
		// Echo received messages back as acknowledgement
		try {
			const parsed = JSON.parse(data);
			ws.send(JSON.stringify({ event: "echo", payload: parsed }));
		} catch {
			ws.send(JSON.stringify({ event: "echo", payload: { raw: String(data) } }));
		}
	});

	ws.on("close", () => {
		clearInterval(pingInterval);
		const current = userConnections.get(userId);
		if (!current) return;
		current.delete(ws);
		if (current.size === 0) {
			userConnections.delete(userId);
		}
	});
});
