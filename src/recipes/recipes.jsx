import React from "react";
import "../global.css";
import "./recipes.css";
import { useEffect, useState } from "react";
import {
    acceptFriendRequest,
    apiRequest,
    getFriends,
    getPendingFriendRequests,
    rejectFriendRequest,
    sendFriendRequest,
    updateRecipeSharing,
} from "../apiRequest";
import { useAuth } from "../global_components/AuthContext";
import { calculateMissingIngredientsFromPantry } from "./recipeUtils";
import { useRecipeActions } from "./useRecipeActions";
import { RecipeModal } from "./RecipeModal";
import { CommentPanel } from "./CommentPanel";
import Accordion from "react-bootstrap/Accordion";

export function Recipes() {
    const [recipes, setRecipes] = useState([]);
    const [pantryItems, setPantryItems] = useState([]);
    const [friends, setFriends] = useState([]);
    const [showShareSelector, setShowShareSelector] = useState(false);
    const [selectedShareFriendIds, setSelectedShareFriendIds] = useState([]);
    const [selectedRecipeForSharing, setSelectedRecipeForSharing] = useState(null);
    const [isSavingShareSelection, setIsSavingShareSelection] = useState(false);
    const [commentOpenRecipeId, setCommentOpenRecipeId] = useState(null);
    const { authReady, isAuthenticated, commentedRecipeCounts, clearCommentedRecipeId } = useAuth();
    const {
        shoppingListMessage,
        setShoppingListMessage,
        showDaySelector,
        handleSaveIngredients,
        handleAddRecipeToCalendar,
        openDaySelector,
        closeDaySelector,
    } = useRecipeActions();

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
        <div className="page-recipes">
            <main id="main-content">
                <div className="container">
                    <h2>Your Saved Recipes</h2>

                    {shoppingListMessage && (
                        <p className="feedback-message" role="status">{shoppingListMessage}</p>
                    )}

                    <section id="my-recipes" className="recipe-view active">
                        <div className="recipe-grid">
                            {recipes.length === 0 ? (
                                <p className="muted">You haven't saved any recipes yet. Find recipes with the AI assistant to start!</p>
                            ) : (
                                recipes.map((recipe) => (
                                    <div key={recipe.recipeId} className="recipe-card-wrapper">
                                        <button
                                            type="button"
                                            className="recipe-card-trigger"
                                            data-bs-toggle="modal"
                                            data-bs-target={`#recipeModal-${recipe.recipeId}`}
                                        >
                                            <article className="recipe-card">
                                                {commentedRecipeCounts[recipe.recipeId] > 0 && (
                                                    <span className="recipe-comment-badge">
                                                        <i className="bi bi-chat-dots-fill"></i> New Comment
                                                    </span>
                                                )}
                                                <h4>{recipe.name}</h4>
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
                                        <div className="recipe-card-actions">
                                            <button
                                                type="button"
                                                className="btn-card-action"
                                                onClick={() => {
                                                    clearCommentedRecipeId(recipe.recipeId);
                                                    setCommentOpenRecipeId(recipe.recipeId);
                                                }}
                                            >
                                                <i className="bi bi-chat-dots"></i> Comments
                                                {commentedRecipeCounts[recipe.recipeId] > 0 && (
                                                    <span className="action-badge">{commentedRecipeCounts[recipe.recipeId]}</span>
                                                )}
                                            </button>
                                            <button
                                                type="button"
                                                className="btn-card-action"
                                                onClick={() => handleShareRecipe(recipe)}
                                            >
                                                <i className="bi bi-share"></i> Share
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {recipes.map((recipe) => (
                            <RecipeModal
                                key={recipe.recipeId}
                                recipe={recipe}
                                isOwner={true}
                                pantryItems={pantryItems}
                                onDelete={handleDeleteRecipe}
                                onAddToCalendar={openDaySelector}
                                onSaveIngredients={handleSaveIngredients}
                            />
                        ))}
                    </section>

                    {/* Comment Panel */}
                    <CommentPanel
                        recipeId={commentOpenRecipeId}
                        isOpen={commentOpenRecipeId !== null}
                        onClose={() => setCommentOpenRecipeId(null)}
                    />

                    {/* Share Selector Modal */}
                    {showShareSelector && selectedRecipeForSharing && (
                        <div
                            className="overlay-backdrop"
                            onClick={() => {
                                if (!isSavingShareSelection) {
                                    setShowShareSelector(false);
                                    setSelectedRecipeForSharing(null);
                                }
                            }}
                        >
                            <div className="overlay-content" onClick={(e) => e.stopPropagation()}>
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

                    {/* Day Selector Modal */}
                    {showDaySelector && (
                        <div className="overlay-backdrop" onClick={closeDaySelector}>
                            <div className="overlay-content overlay-narrow" onClick={(e) => e.stopPropagation()}>
                                <h3 style={{ marginTop: 0 }}>Select Day</h3>
                                <p className="muted">Which day would you like to add this recipe to?</p>
                                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)", marginBottom: "var(--space-md)" }}>
                                    {["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => (
                                        <button
                                            key={day}
                                            className="add-to-calendar-days-btn"
                                            onClick={() => handleAddRecipeToCalendar(day)}
                                        >
                                            {day}
                                        </button>
                                    ))}
                                </div>
                                <button className="add-to-calendar-days-btn" onClick={closeDaySelector}>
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
    const [friendUsername, setFriendUsername] = useState("");
    const [friendActionMessage, setFriendActionMessage] = useState("");
    const [pendingRequests, setPendingRequests] = useState([]);
    const [friends, setFriends] = useState([]);
    const [recipesByFriend, setRecipesByFriend] = useState({});
    const [loadingByFriend, setLoadingByFriend] = useState({});
    const [pantryItems, setPantryItems] = useState([]);
    const [commentOpenRecipeId, setCommentOpenRecipeId] = useState(null);
    const { authReady, isAuthenticated, currentUser, friendCommentedCounts, clearFriendCommentedRecipeId, sharedByFriendCounts, clearSharedByFriend } = useAuth();
    const {
        shoppingListMessage,
        setShoppingListMessage,
        showDaySelector,
        handleSaveIngredients,
        handleAddRecipeToCalendar,
        openDaySelector,
        closeDaySelector,
    } = useRecipeActions();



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
            setPantryItems([]);
            return;
        }

        const loadPantry = async () => {
            try {
                const pantry = await apiRequest("/api/pantry", { method: "GET" });
                setPantryItems(Array.isArray(pantry.items) ? pantry.items : []);
            } catch (error) {
                console.error("Failed to load pantry:", error);
                setPantryItems([]);
            }
        };

        loadPantry();
    }, [authReady, isAuthenticated]);

    const loadFriendRecipes = async (friendId) => {
        if (recipesByFriend[friendId]) return;

        setLoadingByFriend((prev) => ({ ...prev, [friendId]: true }));
        try {
            const response = await apiRequest(`/api/friends/${friendId}/recipes`, { method: "GET" });
            setRecipesByFriend((prev) => ({
                ...prev,
                [friendId]: Array.isArray(response) ? response : [],
            }));
        } catch (error) {
            console.error("Failed to load friend recipes:", error);
            setRecipesByFriend((prev) => ({ ...prev, [friendId]: [] }));
        } finally {
            setLoadingByFriend((prev) => ({ ...prev, [friendId]: false }));
        }
    };

    const handleSendRequest = async (event) => {
        event.preventDefault();
        const username = friendUsername.trim();
        if (!username) return;

        try {
            await sendFriendRequest(username);
            setFriendActionMessage(`Friend request sent to ${username}`);
            setFriendUsername("");
            setTimeout(() => setFriendActionMessage(""), 3000);
        } catch (error) {
            setFriendActionMessage(error.message || "Could not send friend request");
            setTimeout(() => setFriendActionMessage(""), 3000);
        }
    };

    const handleAcceptRequest = async (friendId) => {
        try {
            await acceptFriendRequest(friendId);
            setPendingRequests((prev) => prev.filter((request) => request.id !== friendId));
            setFriendActionMessage("Friend request accepted");
            const response = await getFriends();
            setFriends(Array.isArray(response.friends) ? response.friends : []);
            setTimeout(() => setFriendActionMessage(""), 3000);
        } catch (error) {
            setFriendActionMessage(error.message || "Could not accept request");
        }
    };

    const handleRejectRequest = async (friendId) => {
        try {
            await rejectFriendRequest(friendId);
            setPendingRequests((prev) => prev.filter((request) => request.id !== friendId));
            setFriendActionMessage("Friend request rejected");
            setTimeout(() => setFriendActionMessage(""), 3000);
        } catch (error) {
            setFriendActionMessage(error.message || "Could not reject request");
        }
    };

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

    const handleAccordionSelect = (eventKey) => {
        if (eventKey) {
            loadFriendRecipes(eventKey);
            if (sharedByFriendCounts[eventKey] > 0) {
                clearSharedByFriend(eventKey);
            }
        }
    };

    return (
        <div className="page-recipes">
            <main id="main-content">
                <div className="container">
                    <h2>Friends</h2>

                    {shoppingListMessage && (
                        <p className="feedback-message" role="status">{shoppingListMessage}</p>
                    )}
                    {friendActionMessage && (
                        <p className="feedback-message" role="status">{friendActionMessage}</p>
                    )}

                    {/* Friend search bar */}
                    <form className="friend-search-form" onSubmit={handleSendRequest}>
                        <div className="friend-search-bar">
                            <i className="bi bi-search friend-search-icon"></i>
                            <input
                                type="search"
                                placeholder="Add a friend by username..."
                                value={friendUsername}
                                onChange={(e) => setFriendUsername(e.target.value)}
                                className="friend-search-input"
                            />
                            <button type="submit" className="friend-search-submit">
                                <i className="bi bi-person-plus-fill"></i>
                            </button>
                        </div>
                    </form>

                    {/* Pending requests — only if any exist */}
                    {pendingRequests.length > 0 && (
                        <section className="pending-requests-section">
                            <h3>Pending Requests</h3>
                            <ul className="pending-requests-list">
                                {pendingRequests.map((request) => (
                                    <li key={request.id} className="pending-request-item">
                                        <span className="pending-request-username">{request.username}</span>
                                        <div className="pending-request-actions">
                                            <button type="button" className="btn-accept" onClick={() => handleAcceptRequest(request.id)}>Accept</button>
                                            <button type="button" className="btn-reject" onClick={() => handleRejectRequest(request.id)}>Reject</button>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    {/* Friends accordion list */}
                    {friends.length === 0 ? (
                        <p className="muted" style={{ marginTop: "var(--space-md)" }}>No friends yet. Search for users above to send a friend request!</p>
                    ) : (
                        <Accordion onSelect={handleAccordionSelect} className="friends-accordion">
                            {friends.map((friend) => {
                                const friendRecipes = recipesByFriend[friend.id] || [];
                                const isLoading = Boolean(loadingByFriend[friend.id]);

                                return (
                                    <Accordion.Item eventKey={friend.id} key={friend.id}>
                                        <Accordion.Header>
                                            <span className="friend-accordion-name">{friend.username}</span>
                                            {sharedByFriendCounts[friend.id] > 0 && (
                                                <span className="action-badge" style={{ marginLeft: "0.5rem" }}>
                                                    {sharedByFriendCounts[friend.id]}
                                                </span>
                                            )}
                                        </Accordion.Header>
                                        <Accordion.Body>
                                            {isLoading ? (
                                                <p className="muted">Loading recipes...</p>
                                            ) : friendRecipes.length === 0 ? (
                                                <p className="muted">No shared recipes from {friend.username} yet.</p>
                                            ) : (
                                                <div className="recipe-grid">
                                                    {friendRecipes.map((recipe) => (
                                                        <div key={recipe.recipeId} className="recipe-card-wrapper">
                                                            <button
                                                                type="button"
                                                                className="recipe-card-trigger"
                                                                data-bs-toggle="modal"
                                                                data-bs-target={`#recipeModal-${recipe.recipeId}`}
                                                            >
                                                                <article className="recipe-card">
                                                                    {friendCommentedCounts[recipe.recipeId] > 0 && (
                                                                        <span className="recipe-comment-badge">
                                                                            <i className="bi bi-chat-dots-fill"></i> New Comment
                                                                        </span>
                                                                    )}
                                                                    <h4>{recipe.name}</h4>
                                                                    <p className="recipe-meta">Shared by {friend.username}</p>
                                                                    <p className="recipe-description">{recipe.description || "No description"}</p>
                                                                    <ul className="recipe-ingredients">
                                                                        {recipe.ingredients.map((ingredient, idx) => (
                                                                            <li key={idx}>{ingredient}</li>
                                                                        ))}
                                                                    </ul>
                                                                </article>
                                                            </button>
                                                            <div className="recipe-card-actions">
                                                                <button
                                                                    type="button"
                                                                    className="btn-card-action"
                                                                    onClick={() => {
                                                                        clearFriendCommentedRecipeId(recipe.recipeId);
                                                                        setCommentOpenRecipeId(recipe.recipeId);
                                                                    }}
                                                                >
                                                                    <i className="bi bi-chat-dots"></i> Comments
                                                                    {friendCommentedCounts[recipe.recipeId] > 0 && (
                                                                        <span className="action-badge">{friendCommentedCounts[recipe.recipeId]}</span>
                                                                    )}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="btn-card-action"
                                                                    onClick={() => handleSaveFriendRecipe(recipe)}
                                                                >
                                                                    <i className="bi bi-bookmark"></i> Save
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            {friendRecipes.map((recipe) => (
                                                <RecipeModal
                                                    key={recipe.recipeId}
                                                    recipe={{ ...recipe, sharedBy: friend.username }}
                                                    isOwner={false}
                                                    pantryItems={pantryItems}
                                                    onAddToCalendar={openDaySelector}
                                                    onSaveIngredients={handleSaveIngredients}
                                                />
                                            ))}
                                        </Accordion.Body>
                                    </Accordion.Item>
                                );
                            })}
                        </Accordion>
                    )}

                    {/* Comment Panel */}
                    <CommentPanel
                        recipeId={commentOpenRecipeId}
                        isOpen={commentOpenRecipeId !== null}
                        onClose={() => setCommentOpenRecipeId(null)}
                    />

                    {/* Day Selector Modal */}
                    {showDaySelector && (
                        <div className="overlay-backdrop" onClick={closeDaySelector}>
                            <div className="overlay-content overlay-narrow" onClick={(e) => e.stopPropagation()}>
                                <h3 style={{ marginTop: 0 }}>Select Day</h3>
                                <p className="muted">Which day would you like to add this recipe to?</p>
                                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)", marginBottom: "var(--space-md)" }}>
                                    {["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => (
                                        <button
                                            key={day}
                                            className="add-to-calendar-days-btn"
                                            onClick={() => handleAddRecipeToCalendar(day)}
                                        >
                                            {day}
                                        </button>
                                    ))}
                                </div>
                                <button className="add-to-calendar-days-btn" onClick={closeDaySelector}>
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
