import React from "react";
import "../global.css";
import "./recipes.css";
import { NavLink } from "react-router-dom";
import { useEffect, useState } from "react";
import {
    acceptFriendRequest,
    apiRequest,
    getFriends,
    getPendingFriendRequests,
    getRecipeComments,
    postRecipeComment,
    rejectFriendRequest,
    sendFriendRequest,
    updateRecipeSharing,
} from "../apiRequest";
import { useAuth } from "../global_components/AuthContext";

function normalizeIngredientForMatch(value) {
    if (!value) return "";

    const singularize = (token) => {
        if (token.endsWith("ies") && token.length > 4) return `${token.slice(0, -3)}y`;
        if (token.endsWith("ses") && token.length > 4) return token.slice(0, -2);
        if (token.endsWith("s") && token.length > 3 && !token.endsWith("ss")) {
            return token.slice(0, -1);
        }
        return token;
    };

    const text = String(value)
        .toLowerCase()
        .replace(/\([^)]*\)/g, " ")
        .split(",")[0]
        .replace(/\b\d+(?:[./]\d+)?\b/g, " ")
        .replace(/[^a-z\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    if (!text) return "";

    const units = new Set([
        "cup", "cups", "tablespoon", "tablespoons", "tbsp", "teaspoon", "teaspoons", "tsp",
        "ounce", "ounces", "oz", "pound", "lb", "lbs", "gram", "grams", "g", "kg",
        "clove", "cloves", "slice", "slices", "piece", "pieces", "can", "cans", "jar", "jars",
        "bunch", "sprig", "pinch",
    ]);

    const descriptors = new Set([
        "fresh", "frozen", "diced", "minced", "chopped", "sliced", "thin", "thick", "bite", "sized",
        "boneless", "skinless", "large", "small", "medium", "optional", "to", "taste", "grated", "cubed",
    ]);

    const aliases = {
        breasts: "chicken",
        breast: "chicken",
        thighs: "chicken",
        thigh: "chicken",
        drumsticks: "chicken",
        drumstick: "chicken",
        tenderloins: "chicken",
        tenderloin: "chicken",
        chily: "chili",
    };

    const tokens = text
        .split(" ")
        .map((token) => singularize(token))
        .map((token) => aliases[token] || token)
        .filter((token) => token && !units.has(token) && !descriptors.has(token));

    return tokens.join(" ").trim();
}

function ingredientMatches(pantryValue, recipeValue) {
    const pantryNormalized = normalizeIngredientForMatch(pantryValue);
    const recipeNormalized = normalizeIngredientForMatch(recipeValue);

    if (!pantryNormalized || !recipeNormalized) return false;

    if (
        pantryNormalized === recipeNormalized ||
        pantryNormalized.includes(recipeNormalized) ||
        recipeNormalized.includes(pantryNormalized)
    ) {
        return true;
    }

    const pantryTokens = pantryNormalized.split(" ").filter(Boolean);
    const recipeTokens = recipeNormalized.split(" ").filter(Boolean);
    if (!pantryTokens.length || !recipeTokens.length) return false;

    const pantrySet = new Set(pantryTokens);
    const recipeSet = new Set(recipeTokens);
    const smaller = pantrySet.size <= recipeSet.size ? pantrySet : recipeSet;
    const larger = smaller === pantrySet ? recipeSet : pantrySet;

    for (const token of smaller) {
        if (!larger.has(token)) return false;
    }

    return true;
}

function calculateMissingIngredientsFromPantry(recipeIngredients, pantryItems) {
    if (!Array.isArray(recipeIngredients) || recipeIngredients.length === 0) return [];
    if (!Array.isArray(pantryItems) || pantryItems.length === 0) return recipeIngredients;

    return recipeIngredients.filter(
        (ingredient) => !pantryItems.some((item) => ingredientMatches(item.name, ingredient))
    );
}

function buildCommentTree(comments) {
    const withKeys = (Array.isArray(comments) ? comments : []).map((comment, index) => ({
        ...comment,
        _commentKey: String(comment._id || comment.id || `${comment.recipeId}-${comment.createdAt}-${index}`),
    }));

    const nodes = new Map();
    withKeys.forEach((comment) => {
        nodes.set(comment._commentKey, { ...comment, replies: [] });
    });

    const roots = [];
    withKeys.forEach((comment) => {
        const node = nodes.get(comment._commentKey);
        const parentKey = comment.parentCommentId ? String(comment.parentCommentId) : "";
        const parentNode = nodes.get(parentKey);
        if (parentNode) {
            parentNode.replies.push(node);
        } else {
            roots.push(node);
        }
    });

    return roots;
}

export function Recipes() {
    const [notifications, setNotifications] = useState([]);
    const [shoppingListMessage, setShoppingListMessage] = useState("");
    const [recipes, setRecipes] = useState([]);
    const [pantryItems, setPantryItems] = useState([]);
    const [friends, setFriends] = useState([]);
    const [showDaySelector, setShowDaySelector] = useState(false);
    const [showShareSelector, setShowShareSelector] = useState(false);
    const [selectedShareFriendIds, setSelectedShareFriendIds] = useState([]);
    const [selectedRecipeForSharing, setSelectedRecipeForSharing] = useState(null);
    const [isSavingShareSelection, setIsSavingShareSelection] = useState(false);
    const [selectedRecipeForCalendar, setSelectedRecipeForCalendar] = useState(null);
    const { authReady, isAuthenticated } = useAuth();

    useEffect(() => {
        let notificationInterval;

        if (!authReady || !isAuthenticated) {
			setNotifications([]);
			return undefined;
		}

        const loadNotifications = async () => {
            try {
                const response = await apiRequest("/api/friends/activity", { method: "GET" });
                const activityItems = Array.isArray(response.items) ? response.items : [];

                if (activityItems.length === 0) {
                    setNotifications([]);
                    return;
                }

                let activityIndex = 0;
                setNotifications([activityItems[activityIndex]]);

                notificationInterval = setInterval(() => {
                    activityIndex = (activityIndex + 1) % activityItems.length;
                    const nextItem = {
                        ...activityItems[activityIndex],
                        id: `${activityItems[activityIndex].id}-${Date.now()}`,
                        timestamp: new Date().toLocaleTimeString(),
                    };

                    setNotifications((prev) => [nextItem, ...prev].slice(0, 2));
                }, 3000);
            } catch (error) {
                console.error("Failed to load friend activity:", error);
                setNotifications([]);
            }
        };

        loadNotifications();

        return () => {
            if (notificationInterval) {
                clearInterval(notificationInterval);
            }
        };
    }, [authReady, isAuthenticated]);

    useEffect(() => {
        if (!authReady || !isAuthenticated) {
			setRecipes([]);
            setPantryItems([]);
			return;
		}

        const loadRecipes = async () => {
            const recipes = await apiRequest("/api/recipes", { method: "GET" });
            setRecipes(Array.isArray(recipes) ? recipes : []);
        };
        loadRecipes();
    }, [authReady, isAuthenticated]);

    useEffect(() => {
        if (!authReady || !isAuthenticated) {
            setPantryItems([]);
            return;
        }

        const loadPantry = async () => {
            try {
                const pantry = await apiRequest("/api/pantry", { method: "GET" });
                setPantryItems(Array.isArray(pantry.items) ? pantry.items : []);
            } catch (error) {
                console.error("Failed to load pantry for recipe comparison:", error);
                setPantryItems([]);
            }
        };

        loadPantry();
    }, [authReady, isAuthenticated]);

    useEffect(() => {
        if (!authReady || !isAuthenticated) {
            setFriends([]);
            return;
        }

        const loadFriends = async () => {
            try {
                const response = await getFriends();
                setFriends(Array.isArray(response.friends) ? response.friends : []);
            } catch (error) {
                console.error("Failed to load friends:", error);
                setFriends([]);
            }
        };

        loadFriends();
    }, [authReady, isAuthenticated]);

    // Handle save ingredients
    const handleSaveIngredients = async (missingIngredients, recipeName, recipeId) => {
        try {
            // Handle both array and string inputs
            let ingredientsList;
            if (Array.isArray(missingIngredients)) {
                ingredientsList = missingIngredients;
            } else if (typeof missingIngredients === 'string') {
                ingredientsList = missingIngredients.split(',').map(i => i.trim());
            } else {
                throw new Error('Invalid ingredients format');
            }

            if (ingredientsList.length === 0) {
                setShoppingListMessage('No ingredients to add');
                setTimeout(() => setShoppingListMessage(""), 3000);
                return;
            }

            // Get existing shopping list
            const shoppingResponse = await apiRequest("/api/shopping-list", { method: "GET" });
            const shoppingList = Array.isArray(shoppingResponse.items) ? shoppingResponse.items : [];

            // Add new ingredients (avoid duplicates)
            const addedIngredients = [];
            ingredientsList.forEach(ingredient => {
                const existingItem = shoppingList.find(
                    item => item.name.toLowerCase() === ingredient.toLowerCase()
                );
                
                if (!existingItem) {
                    shoppingList.push({
                        id: `recipe_${Date.now()}_${Math.random()}`,
                        name: ingredient,
                        checked: false,
                        neededFor: [recipeName]
                    });
                    addedIngredients.push(ingredient);
                } else {
                    // Update neededFor if this recipe isn't already listed
                    if (!existingItem.neededFor.includes(recipeName)) {
                        existingItem.neededFor.push(recipeName);
                    }
                }
            });

            await apiRequest("/api/shopping-list", {
                method: "PUT",
                body: JSON.stringify({ items: shoppingList }),
            });

            if (addedIngredients.length === 0) {
                setShoppingListMessage('Already added to shopping list');
            } else {
                setShoppingListMessage(`✓ Added ${addedIngredients.length} items to shopping list`);
            }
            setTimeout(() => setShoppingListMessage(""), 3000);

            // Close the Bootstrap modal
            if (recipeId) {
                const modalElement = document.getElementById(`recipeModal-${recipeId}`);
                if (modalElement) {
                    const bootstrapModal = bootstrap.Modal.getInstance(modalElement);
                    if (bootstrapModal) bootstrapModal.hide();
                }
            }
        } catch (error) {
            console.error("Error saving ingredients:", error);
            setShoppingListMessage(`Error: ${error.message}`);
            setTimeout(() => setShoppingListMessage(""), 3000);
        }
    };

    // Handle add recipe to calendar
    const handleAddRecipeToCalendar = async (day) => {
        if (!selectedRecipeForCalendar) return;

        const recipe = selectedRecipeForCalendar;
        
        // Calculate the current week's Monday
        const today = new Date();
        const currentDay = today.getDay();
        const diff = today.getDate() - currentDay + (currentDay === 0 ? -6 : 1);
        const weekStart = new Date(today.setDate(diff));
        
        const key = `${weekStart.toISOString().split('T')[0]}_${day}`;
        
        // Get existing meal plan
        const mealPlanResponse = await apiRequest("/api/meal-plan", { method: "GET" });
        const mealPlan = mealPlanResponse.plan && typeof mealPlanResponse.plan === "object"
            ? mealPlanResponse.plan
            : {};

        if (!mealPlan[key]) {
            mealPlan[key] = [];
        }

        // Avoid duplicates
        if (!mealPlan[key].some(r => r.id === recipe.recipeId)) {
            mealPlan[key].push({ id: recipe.recipeId, name: recipe.name });
        }

        await apiRequest("/api/meal-plan", {
            method: "PUT",
            body: JSON.stringify({ plan: mealPlan }),
        });
        setShoppingListMessage(`✓ Added "${recipe.name}" to ${day}`);
        setTimeout(() => setShoppingListMessage(""), 3000);
        
        // Close the Bootstrap modal
        const modalElement = document.getElementById(`recipeModal-${recipe.recipeId}`);
        if (modalElement) {
            const bootstrapModal = bootstrap.Modal.getInstance(modalElement);
            if (bootstrapModal) bootstrapModal.hide();
        }
        
        setShowDaySelector(false);
        setSelectedRecipeForCalendar(null);
    };

    // Handle delete recipe
    const handleDeleteRecipe = async (recipeId, recipeName) => {
        const confirmed = window.confirm(`Are you sure you want to delete "${recipeName}"? This action cannot be undone.`);
        if (confirmed) {
            await apiRequest(`/api/recipes/${recipeId}`, { method: "DELETE" });
            setRecipes((prev) => prev.filter((recipe) => recipe.recipeId !== recipeId));
            return true;
        }
        return false;
    };

    const handleShareRecipe = (recipe) => {
        const sharedWith = Array.isArray(recipe.sharedWith) ? recipe.sharedWith : [];
        setSelectedShareFriendIds(sharedWith.map((id) => String(id)));
        setSelectedRecipeForSharing(recipe);
        setShowShareSelector(true);
    };

    const handleToggleShareFriend = (friendId) => {
        setSelectedShareFriendIds((prev) => {
            const normalizedId = String(friendId);
            if (prev.includes(normalizedId)) {
                return prev.filter((id) => id !== normalizedId);
            }
            return [...prev, normalizedId];
        });
    };

    const handleSaveShareSelection = async () => {
        if (!selectedRecipeForSharing) return;

        setIsSavingShareSelection(true);
        try {
            await updateRecipeSharing(selectedRecipeForSharing.recipeId, selectedShareFriendIds);
            setRecipes((prev) => prev.map((item) => (
                item.recipeId === selectedRecipeForSharing.recipeId
                    ? { ...item, sharedWith: selectedShareFriendIds }
                    : item
            )));
            setShoppingListMessage(`Updated sharing for "${selectedRecipeForSharing.name}"`);
            setTimeout(() => setShoppingListMessage(""), 3000);
            setShowShareSelector(false);
            setSelectedRecipeForSharing(null);
        } catch (error) {
            setShoppingListMessage(error.message || "Could not share recipe");
            setTimeout(() => setShoppingListMessage(""), 3000);
        } finally {
            setIsSavingShareSelection(false);
        }
    };

    return (
        <div className="page-recipes">\n            <main id="main-content">
                <div className="container">
                    <h2>Recipes</h2>

                    <section aria-labelledby="recipe-api-title" className="placeholder-card">
                        <h3 id="recipe-api-title">
                            Friends' Activity
                        </h3>
                        <p className="muted">
                            Recent recipe activity from the backend API
                        </p>

                        <ul className="notification-feed" role="log" aria-live="polite" aria-label="Recipe notifications">
                            {notifications.length === 0 ? (
                                <li className="muted">Waiting for notifications...</li>
                            ) : (
                                notifications.map(notif => (
                                    <li key={notif.id}>
                                        <span className="notification-message">{notif.message}</span>
                                        <span className="notification-time">{notif.timestamp}</span>
                                    </li>
                                ))
                            )}
                        </ul>

                        {shoppingListMessage && (
                            <p className="feedback-message" role="status">{shoppingListMessage}</p>
                        )}
                    </section>

                    {/* View Toggle */}
                    <div className="recipe-filters">
                        <NavLink to="/recipes"
                            data-filter="my-recipes"
                            className="filter-btn"
                            end
                        >
                            My Recipes
                        </NavLink>
                        <NavLink
                            className="filter-btn"
                            to="/recipes/friends"
                            data-filter="friends-recipes"
                        >
                            Friends' Recipes
                        </NavLink>
                    </div>

                    {/* My Recipes View */}
                    <section id="my-recipes" className="recipe-view active">
                        <h3>Your Saved Recipes</h3>
                        <div className="recipe-grid">
                            {recipes.length === 0 ? (<p className="muted">You haven't saved any recipes yet. Find recipes with the AI assistant to start!</p>) : (
                                recipes.map(recipe => (
                                    <button
                                        key={recipe.recipeId}
                                        type="button"
                                        className="recipe-card-trigger"
                                        data-bs-toggle="modal"
                                        data-bs-target={`#recipeModal-${recipe.recipeId}`}
                                    >
                                        <article className="recipe-card">
                                            <h4>{recipe.name}</h4>
                                            <p className="recipe-meta">Shared by You</p>
                                            <p className="recipe-meta">Shared with {(recipe.sharedWith || []).length} friend(s)</p>
                                            <p className="recipe-description">
                                                {recipe.description || "No description provided."}
                                            </p>
                                            <ul className="recipe-ingredients">
                                                {recipe.ingredients.map((ingredient, idx) => (
                                                    <li key={idx}>{ingredient}</li>
                                                ))}
                                            </ul>
                                        </article>
                                    </button>
                                ))
                            )}
                            </div>

                    {/* Dynamic Recipe Modals */}
                    {recipes.map(recipe => (
                        <div
                            key={recipe.recipeId}
                            className="modal fade"
                            id={`recipeModal-${recipe.recipeId}`}
                            tabIndex="-1"
                            aria-hidden="true"
                        >
                            <div className="modal-dialog modal-dialog-centered modal-lg">
                                <div className="modal-content">
                                    <div className="modal-header">
                                        <h5 className="modal-title">{recipe.name}</h5>
                                        <button
                                            type="button"
                                            className="btn-close"
                                            data-bs-dismiss="modal"
                                            aria-label="Close"
                                        ></button>
                                    </div>
                                    <div className="modal-body">
                                        {(() => {
                                            const missing = calculateMissingIngredientsFromPantry(recipe.ingredients, pantryItems);
                                            return (
                                                <>
                                        <p className="text-muted mb-3">
                                            Shared by You{recipe.time ? ` • ${recipe.time} minutes` : ''}
                                        </p>
                                        <p>{recipe.description || "No description"}</p>
                                        <h6>Ingredients</h6>
                                        <ul>
                                            {recipe.ingredients.map((ingredient, idx) => (
                                                <li key={idx}>{ingredient}</li>
                                            ))}
                                        </ul>
                                        <h6>Steps</h6>
                                        <ol>
                                            {recipe.steps.map((step, idx) => (
                                                <li key={idx}>{step}</li>
                                            ))}
                                        </ol>
                                        <h6>Missing Ingredients</h6>
                                        <ul>
                                            {missing.length > 0 ? (
                                                missing.map((ingredient, idx) => (
                                                    <li key={idx}>{ingredient}</li>
                                                ))
                                            ) : (
                                                <li>None! You have all the ingredients.</li>
                                            )}
                                        </ul>
                                                </>
                                            );
                                        })()}
                                    </div>
                                    <div className="modal-footer">
                                        <button
                                            type="button"
                                            className="btn btn-outline-secondary"
                                            data-bs-dismiss="modal"
                                        >
                                            Close
                                        </button>
                                        {(() => {
                                            const missing = calculateMissingIngredientsFromPantry(recipe.ingredients, pantryItems);
                                            return missing.length > 0 ? (
                                                <button
                                                    className="btn btn-primary"
                                                    onClick={() => handleSaveIngredients(missing, recipe.name, recipe.recipeId)}
                                                >
                                                    Add Missing Ingredients to Shopping List
                                                </button>
                                            ) : null;
                                        })()}
                                        <button
                                            type="button"
                                            style={{backgroundColor: "#b6d6b7", borderColor: "white"}}
                                            id= "add-to-calendar-btn"
                                            className="btn btn-success"
                                            onClick={() => {
                                                setSelectedRecipeForCalendar(recipe);
                                                setShowDaySelector(true);
                                            }}
                                        >
                                            Add to Calendar
                                        </button>
                                        <button type="button" className="btn btn-secondary" onClick={() => handleShareRecipe(recipe)}>
                                            Share Recipe
                                        </button>
                                        <button
                                            type="button"
                                            className="btn btn-danger delete-recipe"
                                            onClick={async () => {
                                                const deleted = await handleDeleteRecipe(recipe.recipeId, recipe.name);
                                                if (deleted) {
                                                    const modal = bootstrap.Modal.getInstance(document.getElementById(`recipeModal-${recipe.recipeId}`));
                                                    if (modal) modal.hide();
                                                }
                                            }}
                                        >
                                            Delete recipe
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}

                    </section>

                    {/* Day Selector Modal */}
                    {showShareSelector && selectedRecipeForSharing && (
                        <div
                            style={{
                                position: "fixed",
                                inset: 0,
                                backgroundColor: "rgba(0, 0, 0, 0.5)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                zIndex: 1060,
                            }}
                            onClick={() => {
                                if (!isSavingShareSelection) {
                                    setShowShareSelector(false);
                                    setSelectedRecipeForSharing(null);
                                }
                            }}
                        >
                            <div
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                    backgroundColor: "white",
                                    borderRadius: "var(--radius-md)",
                                    padding: "var(--space-lg)",
                                    width: "100%",
                                    maxWidth: "520px",
                                    boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
                                }}
                            >
                                <h3 style={{ marginTop: 0 }}>Share Recipe</h3>
                                <p className="muted">Choose which friends can see "{selectedRecipeForSharing.name}".</p>
                                {friends.length === 0 ? (
                                    <p className="muted">No friends yet. Add friends from the Friends page first.</p>
                                ) : (
                                    <ul className="api-results" style={{ marginBottom: "var(--space-md)" }}>
                                        {friends.map((friend) => {
                                            const friendId = String(friend.id);
                                            const isChecked = selectedShareFriendIds.includes(friendId);
                                            return (
                                                <li key={friend.id} style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                                    <input
                                                        id={`share-${selectedRecipeForSharing.recipeId}-${friend.id}`}
                                                        type="checkbox"
                                                        checked={isChecked}
                                                        onChange={() => handleToggleShareFriend(friend.id)}
                                                    />
                                                    <label htmlFor={`share-${selectedRecipeForSharing.recipeId}-${friend.id}`}>
                                                        {friend.username}
                                                    </label>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                                <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-sm)" }}>
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary"
                                        onClick={() => {
                                            setShowShareSelector(false);
                                            setSelectedRecipeForSharing(null);
                                        }}
                                        disabled={isSavingShareSelection}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={handleSaveShareSelection}
                                        disabled={isSavingShareSelection || friends.length === 0}
                                    >
                                        {isSavingShareSelection ? "Saving..." : "Save Sharing"}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {showDaySelector && (
                        <div
                            style={{
                                position: "fixed",
                                inset: 0,
                                backgroundColor: "rgba(0, 0, 0, 0.5)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                zIndex: 1060,
                            }}
                            onClick={() => setShowDaySelector(false)}
                        >
                            <div
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                    backgroundColor: "white",
                                    borderRadius: "var(--radius-md)",
                                    padding: "var(--space-lg)",
                                    maxWidth: "400px",
                                    boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
                                }}
                            >
                                <h3 style={{ marginTop: 0 }}>Select Day</h3>
                                <p className="muted">Which day would you like to add this recipe to?</p>
                                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)", marginBottom: "var(--space-md)" }}>
                                    {["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => (
                                        <button
                                            key={day}
                                            onClick={() => handleAddRecipeToCalendar(day)}
                                            style={{
                                                width: "100%",
                                                textAlign: "left",
                                                padding: "var(--space-sm)",
                                                backgroundColor: "#f3f4f6",
                                                border: "1px solid #d1d5db",
                                                borderRadius: "var(--radius-sm)",
                                                cursor: "pointer",
                                                fontSize: "0.95rem",
                                                textTransform: "capitalize",
                                            }}
                                        >
                                            {day}
                                        </button>
                                    ))}
                                </div>
                                <button
                                    onClick={() => setShowDaySelector(false)}
                                    style={{
                                        width: "100%",
                                        padding: "var(--space-sm)",
                                        backgroundColor: "#f3f4f6",
                                        border: "1px solid #d1d5db",
                                        borderRadius: "var(--radius-sm)",
                                        cursor: "pointer",
                                        fontSize: "0.95rem",
                                    }}
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}

export function FriendsRecipes() {
    const [notifications, setNotifications] = useState([]);
    const [friendUsername, setFriendUsername] = useState("");
    const [friendActionMessage, setFriendActionMessage] = useState("");
    const [pendingRequests, setPendingRequests] = useState([]);
    const [friendNameById, setFriendNameById] = useState({});
    const [commentsByRecipe, setCommentsByRecipe] = useState({});
    const [commentsLoadingByRecipe, setCommentsLoadingByRecipe] = useState({});
    const [commentInputByRecipe, setCommentInputByRecipe] = useState({});
    const [replyTargetByRecipe, setReplyTargetByRecipe] = useState({});
    const [shoppingListMessage, setShoppingListMessage] = useState("");
    const [friendsRecipes, setFriendsRecipes] = useState([]);
    const [pantryItems, setPantryItems] = useState([]);
    const [showDaySelector, setShowDaySelector] = useState(false);
    const [selectedRecipeForCalendar, setSelectedRecipeForCalendar] = useState(null);
    const { authReady, isAuthenticated, currentUser, notificationsEnabled, clearFriendsUnreadCount } = useAuth();

    useEffect(() => {
        if (!authReady || !isAuthenticated) return;
        clearFriendsUnreadCount();
    }, [authReady, isAuthenticated, clearFriendsUnreadCount]);

    useEffect(() => {
        let notificationInterval;
        let recipeInterval;

        if (!authReady || !isAuthenticated || !notificationsEnabled) {
			setNotifications([]);
			setFriendsRecipes([]);
			return undefined;
		}

        const loadFriendRecipes = async () => {
            try {
                const [activityResponse, recipesResponse] = await Promise.all([
                    apiRequest("/api/friends/activity", { method: "GET" }),
                    apiRequest("/api/friends/recipes", { method: "GET" }),
                ]);

                const activityItems = Array.isArray(activityResponse.items) ? activityResponse.items : [];
                const recipeItems = Array.isArray(recipesResponse.items) ? recipesResponse.items : [];

                if (activityItems.length > 0) {
                    let activityIndex = 0;
                    setNotifications([activityItems[activityIndex]]);

                    notificationInterval = setInterval(() => {
                        activityIndex = (activityIndex + 1) % activityItems.length;
                        const nextItem = {
                            ...activityItems[activityIndex],
                            id: `${activityItems[activityIndex].id}-${Date.now()}`,
                            timestamp: new Date().toLocaleTimeString(),
                        };

                        setNotifications((prev) => [nextItem, ...prev].slice(0, 2));
                    }, 3000);
                } else {
                    setNotifications([]);
                }

                if (recipeItems.length > 0) {
                    let recipeIndex = 0;
                    setFriendsRecipes([recipeItems[recipeIndex]]);

                    recipeInterval = setInterval(() => {
                        recipeIndex = (recipeIndex + 1) % recipeItems.length;
                        const nextRecipe = recipeItems[recipeIndex];

                        setFriendsRecipes((prev) => {
                            const remainingRecipes = prev.filter(
                                (recipe) => recipe.recipeId !== nextRecipe.recipeId
                            );
                            return [nextRecipe, ...remainingRecipes];
                        });
                    }, 3000);
                } else {
                    setFriendsRecipes([]);
                }
            } catch (error) {
                console.error("Failed to load friend recipe data:", error);
                setNotifications([]);
                setFriendsRecipes([]);
            }
        };

        loadFriendRecipes();

        return () => {
            if (notificationInterval) {
                clearInterval(notificationInterval);
            }
            if (recipeInterval) {
                clearInterval(recipeInterval);
            }
        };
    }, [authReady, isAuthenticated, notificationsEnabled]);

    useEffect(() => {
        if (!authReady || !isAuthenticated) {
            setPendingRequests([]);
            return;
        }

        const loadRequests = async () => {
            try {
                const response = await getPendingFriendRequests();
                setPendingRequests(Array.isArray(response.requests) ? response.requests : []);
            } catch (error) {
                console.error("Failed to load pending requests:", error);
                setPendingRequests([]);
            }
        };

        loadRequests();
    }, [authReady, isAuthenticated]);

    useEffect(() => {
        if (!authReady || !isAuthenticated) {
            setFriendNameById({});
            return;
        }

        const loadFriendDirectory = async () => {
            try {
                const response = await getFriends();
                const friends = Array.isArray(response.friends) ? response.friends : [];
                const directory = friends.reduce((acc, friend) => {
                    acc[friend.id] = friend.username;
                    return acc;
                }, {});
                setFriendNameById(directory);
            } catch (error) {
                console.error("Failed to load friends directory:", error);
                setFriendNameById({});
            }
        };

        loadFriendDirectory();
    }, [authReady, isAuthenticated]);

    const handleSendRequest = async (event) => {
        event.preventDefault();
        const username = friendUsername.trim();
        if (!username) return;

        try {
            await sendFriendRequest(username);
            setFriendActionMessage(`Friend request sent to ${username}`);
            setFriendUsername("");
        } catch (error) {
            setFriendActionMessage(error.message || "Could not send friend request");
        }
    };

    const handleAcceptRequest = async (friendId) => {
        try {
            await acceptFriendRequest(friendId);
            setPendingRequests((prev) => prev.filter((request) => request.id !== friendId));
            setFriendActionMessage("Friend request accepted");
        } catch (error) {
            setFriendActionMessage(error.message || "Could not accept request");
        }
    };

    const handleRejectRequest = async (friendId) => {
        try {
            await rejectFriendRequest(friendId);
            setPendingRequests((prev) => prev.filter((request) => request.id !== friendId));
            setFriendActionMessage("Friend request rejected");
        } catch (error) {
            setFriendActionMessage(error.message || "Could not reject request");
        }
    };

    const getCommentAuthor = (userId, explicitUsername) => {
        if (explicitUsername) return explicitUsername;
        if (!userId) return "Friend";
        if (currentUser?.id === userId) return "You";
        return friendNameById[userId] || "Friend";
    };

    const loadRecipeComments = async (recipeId, options = {}) => {
        const { silent = false } = options;
        if (!silent) {
            setCommentsLoadingByRecipe((prev) => ({ ...prev, [recipeId]: true }));
        }
        try {
            const response = await getRecipeComments(recipeId);
            setCommentsByRecipe((prev) => ({
                ...prev,
                [recipeId]: Array.isArray(response.comments) ? response.comments : [],
            }));
        } catch (error) {
            if (!silent) {
                setFriendActionMessage(error.message || "Could not load comments");
            }
        } finally {
            if (!silent) {
                setCommentsLoadingByRecipe((prev) => ({ ...prev, [recipeId]: false }));
            }
        }
    };

    useEffect(() => {
        if (!authReady || !isAuthenticated || !notificationsEnabled) return undefined;

        const eventSource = new EventSource("/api/events");
        eventSource.onmessage = (event) => {
            try {
                const parsed = JSON.parse(event.data || "{}");
                if (parsed?.event !== "recipe.comment_added") return;
                const recipeId = String(parsed?.payload?.recipeId || "");
                if (!recipeId) return;

                setNotifications((prev) => [
                    {
                        id: `comment-${recipeId}-${Date.now()}`,
                        message: "New comment on a shared recipe",
                        timestamp: new Date().toLocaleTimeString(),
                    },
                    ...prev,
                ].slice(0, 2));

                loadRecipeComments(recipeId, { silent: true });
            } catch {
                // ignore malformed events
            }
        };

        return () => {
            eventSource.close();
        };
    }, [authReady, isAuthenticated, notificationsEnabled]);

    useEffect(() => {
        if (!authReady || !isAuthenticated || !notificationsEnabled) return undefined;
        const trackedRecipeIds = Object.keys(commentsByRecipe);
        if (trackedRecipeIds.length === 0) return undefined;

        const interval = setInterval(() => {
            trackedRecipeIds.forEach((recipeId) => {
                loadRecipeComments(recipeId, { silent: true });
            });
        }, 10000);

        return () => clearInterval(interval);
    }, [authReady, isAuthenticated, notificationsEnabled, commentsByRecipe]);

    const handleSaveFriendRecipe = async (recipe) => {
        try {
            const copyRecipeId = `${recipe.recipeId}-copy-${Date.now()}`;
            await apiRequest("/api/recipes", {
                method: "POST",
                body: JSON.stringify({
                    recipeId: copyRecipeId,
                    recipeName: recipe.name,
                    recipeTime: recipe.time,
                    recipeDescription: recipe.description,
                    recipeIngredients: recipe.ingredients,
                    recipeSteps: recipe.steps,
                    sourceRecipeId: recipe.recipeId,
                    sourceSharedBy: recipe.sharedBy,
                }),
            });
            setShoppingListMessage(`Saved "${recipe.name}" to your recipes`);
        } catch (error) {
            setShoppingListMessage(error.message || "Could not save this recipe");
        } finally {
            setTimeout(() => setShoppingListMessage(""), 3000);
        }
    };

    const handleSubmitComment = async (recipeId) => {
        const text = (commentInputByRecipe[recipeId] || "").trim();
        if (!text) return;

        try {
            await postRecipeComment(recipeId, {
                text,
                parentCommentId: replyTargetByRecipe[recipeId] || null,
            });
            setCommentInputByRecipe((prev) => ({ ...prev, [recipeId]: "" }));
            setReplyTargetByRecipe((prev) => ({ ...prev, [recipeId]: null }));
            await loadRecipeComments(recipeId);
        } catch (error) {
            setFriendActionMessage(error.message || "Could not post comment");
        }
    };

    const renderCommentNodes = (nodes, recipeId, depth = 0) => {
        return nodes.map((comment) => (
            <li key={comment._commentKey} className="comment-item" style={{ marginLeft: depth ? `${Math.min(depth * 1.25, 3)}rem` : "0" }}>
                <div className="comment-meta">
                    <strong>{getCommentAuthor(comment.userId, comment.authorUsername)}</strong>
                    <span>{comment.createdAt ? new Date(comment.createdAt).toLocaleString() : ""}</span>
                </div>
                <p>{comment.text}</p>
                <button
                    type="button"
                    className="comment-reply-btn"
                    onClick={() => setReplyTargetByRecipe((prev) => ({ ...prev, [recipeId]: comment._commentKey }))}
                >
                    Reply
                </button>
                {Array.isArray(comment.replies) && comment.replies.length > 0 ? (
                    <ul className="comment-list">
                        {renderCommentNodes(comment.replies, recipeId, depth + 1)}
                    </ul>
                ) : null}
            </li>
        ));
    };

    useEffect(() => {
        if (!authReady || !isAuthenticated) {
			setPantryItems([]);
			return;
		}

        const loadPantry = async () => {
            try {
                const pantry = await apiRequest("/api/pantry", { method: "GET" });
                setPantryItems(Array.isArray(pantry.items) ? pantry.items : []);
            } catch (error) {
                console.error("Failed to load pantry for recipe comparison:", error);
                setPantryItems([]);
            }
        };

        loadPantry();
    }, [authReady, isAuthenticated]);

    // Calculate missing ingredients based on user's pantry
    const calculateMissingIngredients = (recipeIngredients) =>
        calculateMissingIngredientsFromPantry(recipeIngredients, pantryItems);

    // Handle save ingredients
    const handleSaveIngredients = async (missingIngredients, recipeName, recipeId) => {
        try {
            // Handle both array and string inputs
            let ingredientsList;
            if (Array.isArray(missingIngredients)) {
                ingredientsList = missingIngredients;
            } else if (typeof missingIngredients === 'string') {
                ingredientsList = missingIngredients.split(',').map(i => i.trim());
            } else {
                throw new Error('Invalid ingredients format');
            }

            if (ingredientsList.length === 0) {
                setShoppingListMessage('No ingredients to add');
                setTimeout(() => setShoppingListMessage(""), 3000);
                return;
            }

            // Get existing shopping list
            const shoppingResponse = await apiRequest("/api/shopping-list", { method: "GET" });
            const shoppingList = Array.isArray(shoppingResponse.items) ? shoppingResponse.items : [];

            // Add new ingredients (avoid duplicates)
            const addedIngredients = [];
            ingredientsList.forEach(ingredient => {
                const existingItem = shoppingList.find(
                    item => item.name.toLowerCase() === ingredient.toLowerCase()
                );
                
                if (!existingItem) {
                    shoppingList.push({
                        id: `recipe_${Date.now()}_${Math.random()}`,
                        name: ingredient,
                        checked: false,
                        neededFor: [recipeName]
                    });
                    addedIngredients.push(ingredient);
                } else {
                    // Update neededFor if this recipe isn't already listed
                    if (!existingItem.neededFor.includes(recipeName)) {
                        existingItem.neededFor.push(recipeName);
                    }
                }
            });

            await apiRequest("/api/shopping-list", {
                method: "PUT",
                body: JSON.stringify({ items: shoppingList }),
            });

            if (addedIngredients.length === 0) {
                setShoppingListMessage('Already added to shopping list');
            } else {
                setShoppingListMessage(`✓ Added ${addedIngredients.length} items to shopping list`);
            }
            setTimeout(() => setShoppingListMessage(""), 3000);

            // Close the Bootstrap modal
            if (recipeId) {
                const modalElement = document.getElementById(`recipeModal-${recipeId}`);
                if (modalElement) {
                    const bootstrapModal = bootstrap.Modal.getInstance(modalElement);
                    if (bootstrapModal) bootstrapModal.hide();
                }
            }
        } catch (error) {
            console.error("Error saving ingredients:", error);
            setShoppingListMessage(`Error: ${error.message}`);
            setTimeout(() => setShoppingListMessage(""), 3000);
        }
    };

    // Handle add recipe to calendar
    const handleAddRecipeToCalendar = async (day) => {
        if (!selectedRecipeForCalendar) return;

        const recipe = selectedRecipeForCalendar;
        
        // Calculate the current week's Monday
        const today = new Date();
        const currentDay = today.getDay();
        const diff = today.getDate() - currentDay + (currentDay === 0 ? -6 : 1);
        const weekStart = new Date(today.setDate(diff));
        
        const key = `${weekStart.toISOString().split('T')[0]}_${day}`;
        
        // Get existing meal plan
        const mealPlanResponse = await apiRequest("/api/meal-plan", { method: "GET" });
        const mealPlan = mealPlanResponse.plan && typeof mealPlanResponse.plan === "object"
            ? mealPlanResponse.plan
            : {};

        if (!mealPlan[key]) {
            mealPlan[key] = [];
        }

        // Avoid duplicates
        if (!mealPlan[key].some(r => r.id === recipe.recipeId)) {
            mealPlan[key].push({ id: recipe.recipeId, name: recipe.name });
        }

        await apiRequest("/api/meal-plan", {
            method: "PUT",
            body: JSON.stringify({ plan: mealPlan }),
        });
        setShoppingListMessage(`✓ Added "${recipe.name}" to ${day}`);
        setTimeout(() => setShoppingListMessage(""), 3000);
        
        // Close the Bootstrap modal
        const modalElement = document.getElementById(`recipeModal-${recipe.recipeId}`);
        if (modalElement) {
            const bootstrapModal = bootstrap.Modal.getInstance(modalElement);
            if (bootstrapModal) bootstrapModal.hide();
        }
        
        setShowDaySelector(false);
        setSelectedRecipeForCalendar(null);
    };

    // Handle delete recipe
    const handleDeleteRecipe = (recipeId, recipeName) => {
        const confirmed = window.confirm(`Are you sure you want to delete "${recipeName}"? This action cannot be undone.`);
        if (confirmed) {
            setFriendsRecipes((prev) => prev.filter((recipe) => recipe.recipeId !== recipeId));
            return true;
        }
        return false;
    };

    return (
        <div className="page-recipes">
            <main id="main-content">
                <div className="container">
                    <h2>Recipes</h2>

                    <section aria-labelledby="recipe-api-title" className="placeholder-card">
                        <h3 id="recipe-api-title">
                            Friends' Activity
                        </h3>
                        <p className="muted">
                            Recent recipe activity from the backend API
                        </p>

                        <ul className="notification-feed" role="log" aria-live="polite" aria-label="Recipe notifications">
                            {notifications.length === 0 ? (
                                <li className="muted">Waiting for notifications...</li>
                            ) : (
                                notifications.map(notif => (
                                    <li key={notif.id}>
                                        <span className="notification-message">{notif.message}</span>
                                        <span className="notification-time">{notif.timestamp}</span>
                                    </li>
                                ))
                            )}
                        </ul>

                        {shoppingListMessage && (
                            <p className="feedback-message" role="status">{shoppingListMessage}</p>
                        )}
                    </section>

                    <section className="placeholder-card" aria-labelledby="friend-actions-title">
                        <h3 id="friend-actions-title">Friend Management</h3>
                        <form className="inline-form" onSubmit={handleSendRequest}>
                            <label htmlFor="friend-username">Add by username</label>
                            <input
                                id="friend-username"
                                type="text"
                                placeholder="username"
                                value={friendUsername}
                                onChange={(event) => setFriendUsername(event.target.value)}
                            />
                            <button type="submit">Send Request</button>
                        </form>

                        <h4 style={{ marginTop: "1rem" }}>Pending Requests</h4>
                        <ul className="api-results">
                            {pendingRequests.length === 0 ? (
                                <li className="muted">No pending requests.</li>
                            ) : (
                                pendingRequests.map((request) => (
                                    <li key={request.id}>
                                        <span>{request.username}</span>
                                        <div style={{ display: "inline-flex", gap: "0.5rem", marginLeft: "0.75rem" }}>
                                            <button type="button" onClick={() => handleAcceptRequest(request.id)}>Accept</button>
                                            <button type="button" onClick={() => handleRejectRequest(request.id)}>Reject</button>
                                        </div>
                                    </li>
                                ))
                            )}
                        </ul>
                        {friendActionMessage && <p className="muted">{friendActionMessage}</p>}
                    </section>

                    {/* View Toggle */}
                    <div className="recipe-filters">
                        <NavLink to="/recipes" 
                            data-filter="my-recipes" 
                            className="filter-btn"
                            end
                        >
                            My Recipes
                        </NavLink>
                        <NavLink
                            to="/recipes/friends"
                            className="filter-btn"
                            data-filter="friends-recipes"
                        >
                            Friends' Recipes
                        </NavLink>
                    </div>

                    {/* Friends' Recipes View */}
                    <section id="friends-recipes" className="recipe-view">
                        <h3>Friends' Saved Recipes</h3>
                        <div className="recipe-grid">
                            {friendsRecipes.length === 0 ? (
                                <p className="muted">No recipes from friends yet. Check back soon!</p>
                            ) : (
                                friendsRecipes.map(recipe => (
                                    <button
                                        key={recipe.recipeId}
                                        type="button"
                                        className="recipe-card-trigger"
                                        data-bs-toggle="modal"
                                        data-bs-target={`#recipeModal-${recipe.recipeId}`}
                                        onClick={() => loadRecipeComments(recipe.recipeId)}
                                    >
                                        <article className="recipe-card">
                                            <h4>{recipe.name}</h4>
                                            <p className="recipe-meta">Shared by {recipe.sharedBy}</p>
                                            <p className="recipe-description">{recipe.description}</p>
                                            <ul className="recipe-ingredients">
                                                {recipe.ingredients.map((ingredient, idx) => (
                                                    <li key={idx}>{ingredient}</li>
                                                ))}
                                            </ul>
                                        </article>
                                    </button>
                                ))
                            )}
                        </div>
                    </section>

                    {/* Dynamic Friend Recipe Modals */}
                    {friendsRecipes.map(recipe => (
                        <div
                            key={recipe.recipeId}
                            className="modal fade"
                            id={`recipeModal-${recipe.recipeId}`}
                            tabIndex="-1"
                            aria-hidden="true"
                        >
                            <div className="modal-dialog modal-dialog-centered modal-lg">
                                <div className="modal-content">
                                    <div className="modal-header">
                                        <h5 className="modal-title">{recipe.name}</h5>
                                        <button
                                            type="button"
                                            className="btn-close"
                                            data-bs-dismiss="modal"
                                            aria-label="Close"
                                        ></button>
                                    </div>
                                    <div className="modal-body">
                                        {(() => {
                                            const comments = commentsByRecipe[recipe.recipeId] || [];
                                            const commentTree = buildCommentTree(comments);
                                            const isLoadingComments = Boolean(commentsLoadingByRecipe[recipe.recipeId]);
                                            const replyTarget = replyTargetByRecipe[recipe.recipeId];
                                            return (
                                                <>
                                        <p className="text-muted mb-3">
                                            Shared by {recipe.sharedBy}{recipe.time ? ` • ${recipe.time} minutes` : ''}
                                        </p>
                                        <p>{recipe.description || "No description"}</p>
                                        <h6>Ingredients</h6>
                                        <ul>
                                            {recipe.ingredients.map((ingredient, idx) => (
                                                <li key={idx}>{ingredient}</li>
                                            ))}
                                        </ul>
                                        <h6>Steps</h6>
                                        <ol>
                                            {recipe.steps.map((step, idx) => (
                                                <li key={idx}>{step}</li>
                                            ))}
                                        </ol>
                                        <h6>Missing Ingredients</h6>
                                        <ul>
                                            {(() => {
                                                const missing = calculateMissingIngredients(recipe.ingredients);
                                                return missing.length > 0 ? (
                                                    missing.map((ingredient, idx) => (
                                                        <li key={idx}>{ingredient}</li>
                                                    ))
                                                ) : (
                                                    <li>None! You have all the ingredients.</li>
                                                );
                                            })()}
                                        </ul>
                                        <h6>Comments</h6>
                                        {isLoadingComments ? (
                                            <p className="muted">Loading comments...</p>
                                        ) : (
                                            <ul className="comment-list">
                                                {commentTree.length === 0 ? (
                                                    <li className="muted">No comments yet. Start the conversation.</li>
                                                ) : renderCommentNodes(commentTree, recipe.recipeId)}
                                            </ul>
                                        )}
                                        {replyTarget ? (
                                            <p className="muted">Replying to a comment. <button type="button" className="comment-reply-btn" onClick={() => setReplyTargetByRecipe((prev) => ({ ...prev, [recipe.recipeId]: null }))}>Cancel reply</button></p>
                                        ) : null}
                                        <div className="comment-compose">
                                            <textarea
                                                value={commentInputByRecipe[recipe.recipeId] || ""}
                                                placeholder="Add a comment"
                                                onChange={(event) => setCommentInputByRecipe((prev) => ({
                                                    ...prev,
                                                    [recipe.recipeId]: event.target.value,
                                                }))}
                                            />
                                            <button type="button" className="btn btn-secondary" onClick={() => handleSubmitComment(recipe.recipeId)}>
                                                Post Comment
                                            </button>
                                        </div>
                                                </>
                                            );
                                        })()}
                                    </div>
                                    <div className="modal-footer">
                                        <button
                                            type="button"
                                            className="btn btn-outline-secondary"
                                            data-bs-dismiss="modal"
                                        >
                                            Close
                                        </button>
                                        {(() => {
                                            const missing = calculateMissingIngredients(recipe.ingredients);
                                            return missing.length > 0 ? (
                                                <button
                                                    className="btn btn-primary"
                                                    onClick={() => handleSaveIngredients(missing, recipe.name, recipe.recipeId)}
                                                >
                                                    Add Missing Ingredients to Shopping List
                                                </button>
                                            ) : null;
                                        })()}
                                        <button
                                            type="button"
                                            className="btn btn-success"
                                            onClick={() => {
                                                setSelectedRecipeForCalendar(recipe);
                                                setShowDaySelector(true);
                                            }}
                                        >
                                            Add to Calendar
                                        </button>
                                        <button
                                            type="button"
                                            className="btn btn-secondary"
                                            onClick={() => handleSaveFriendRecipe(recipe)}
                                        >
                                            Save to My Recipes
                                        </button>
                                        <button
                                            type="button"
                                            className="btn btn-danger delete-recipe"
                                            onClick={() => {
                                                const deleted = handleDeleteRecipe(recipe.recipeId, recipe.name);
                                                if (deleted) {
                                                    const modal = bootstrap.Modal.getInstance(document.getElementById(`recipeModal-${recipe.recipeId}`));
                                                    if (modal) modal.hide();
                                                }
                                            }}
                                        >
                                            Delete recipe
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}

                    {/* Day Selector Modal */}
                    {showDaySelector && (
                        <div
                            style={{
                                position: "fixed",
                                inset: 0,
                                backgroundColor: "rgba(0, 0, 0, 0.5)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                zIndex: 1060,
                            }}
                            onClick={() => setShowDaySelector(false)}
                        >
                            <div
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                    backgroundColor: "white",
                                    borderRadius: "var(--radius-md)",
                                    padding: "var(--space-lg)",
                                    maxWidth: "400px",
                                    boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
                                }}
                            >
                                <h3 style={{ marginTop: 0 }}>Select Day</h3>
                                <p className="muted">Which day would you like to add this recipe to?</p>
                                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)", marginBottom: "var(--space-md)" }}>
                                    {["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => (
                                        <button
                                            className='add-to-calendar-days-btn'
                                            key={day}
                                            onClick={() => handleAddRecipeToCalendar(day)}
                                        >
                                            {day}
                                        </button>
                                    ))}
                                </div>
                                <button
                                    onClick={() => setShowDaySelector(false)}
                                    style={{
                                        width: "100%",
                                        padding: "var(--space-sm)",
                                        backgroundColor: "#f3f4f6",
                                        border: "1px solid #d1d5db",
                                        borderRadius: "var(--radius-sm)",
                                        cursor: "pointer",
                                        fontSize: "0.95rem",
                                    }}
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}