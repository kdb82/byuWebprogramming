import React from "react";
import "../global.css";
import "./calendar.css";
import { useState, useEffect } from "react";
import { apiRequest } from "../apiRequest";

function startOfWeek(date) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
}

export function Calendar() {
    const [shoppingList, setShoppingList] = useState([]);
    const [newIngredient, setNewIngredient] = useState("");
    const [savedRecipes, setSavedRecipes] = useState([]);
    const [weekStart, setWeekStart] = useState(startOfWeek(new Date()));
    const [mealPlan, setMealPlan] = useState({});
    const [showAddRecipeModal, setShowAddRecipeModal] = useState(false);
    const [selectedDay, setSelectedDay] = useState(null);

    useEffect(() => {
        const loadSavedRecipes = async () => {
            try {
                const recipes = await apiRequest("/api/recipes", { method: "GET" });
                setSavedRecipes(Array.isArray(recipes) ? recipes : []);
            } catch (error) {
                console.error("Error loading saved recipes:", error);
                setSavedRecipes([]);
            }
        };
        loadSavedRecipes();
    }, []);

    useEffect(() => {
        const loadData = async () => {
            try {
                const [shopping, meal] = await Promise.all([
                    apiRequest("/api/shopping-list", { method: "GET" }),
                    apiRequest("/api/meal-plan", { method: "GET" })
                ]);

                setShoppingList(Array.isArray(shopping.items) ? shopping.items : []);
                setMealPlan(meal.plan && typeof meal.plan === "object" ? meal.plan : {});
            } catch (error) {
                console.error("Error loading data:", error);
            }
        };
        loadData();
    }, []);


    const formatDate = (date) => {
        return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    };

    const addDays = (date, days) => {
        const result = new Date(date);
        result.setDate(result.getDate() + days);
        return result;
    };


    const saveMealPlan = async (plan) => {
        try {
            const result = await apiRequest("/api/meal-plan", {
                method: "PUT",
                body: JSON.stringify({ plan }),
            });
            setMealPlan(result.plan && typeof result.plan === "object" ? result.plan : {});
        } catch (error) {
            console.error("Error saving meal plan:", error);
        }
    };

    const handleAddRecipeToDay = async (dayName, recipeId, recipeName) => {
        const key = `${weekStart.toISOString().split('T')[0]}_${dayName}`;
        const updatedPlan = { ...mealPlan };

        if (!updatedPlan[key]) {
            updatedPlan[key] = [];
        }

        // Avoid duplicates
        if (!updatedPlan[key].some(r => r.id === recipeId)) {
            updatedPlan[key].push({ id: recipeId, name: recipeName });
        }

        await saveMealPlan(updatedPlan);
    };

    const handleRemoveRecipeFromDay = async (dayName, recipeId) => {
        const key = `${weekStart.toISOString().split('T')[0]}_${dayName}`;
        const updatedPlan = { ...mealPlan };

        if (updatedPlan[key]) {
            updatedPlan[key] = updatedPlan[key].filter(r => r.id !== recipeId);
            if (updatedPlan[key].length === 0) {
                delete updatedPlan[key];
            }
        }

        await saveMealPlan(updatedPlan);
    };

    const saveShoppingList = async (list) => {
        try {
            const result = await apiRequest("/api/shopping-list", {
                method: "PUT",
                body: JSON.stringify({ items: list }),
            });
            setShoppingList(Array.isArray(result.items) ? result.items : []);
        } catch (error) {
            console.error("Error saving shopping list:", error);
        }
    };

    const handlePrevWeek = () => {
        setWeekStart(prev => addDays(prev, -7));
    };

    const handleNextWeek = () => {
        setWeekStart(prev => addDays(prev, 7));
    };

    const handleToggleItem = async (itemId) => {
        const updatedList = shoppingList.map(item =>
            item.id === itemId ? { ...item, checked: !item.checked } : item
        );
        await saveShoppingList(updatedList);
    };

    const handleClearList = async (clearAll) => {
        if (!clearAll) {
            const uncheckedItems = shoppingList.filter(item => !item.checked);
            await saveShoppingList(uncheckedItems);
        } else {
            if (window.confirm("Are you sure you want to clear your ENTIRE shopping list?")) {
                await saveShoppingList([]);
            }
        }
    }

    const handleAddItem = async () => {
        const ingredient = newIngredient.trim();
        const exists = shoppingList.find(item => item.name.toLowerCase() === ingredient.toLowerCase());

        if (exists) {
            alert("This ingredient is already in your shopping list.");
            return;
        }

        const newItem = {
            id: `manual_${Date.now()}`,
            name: ingredient,
            checked: false,
            neededFor: ["Manually Added"]
        }

        await saveShoppingList([...shoppingList, newItem]);
        setNewIngredient("");
    };

    return (
        <div className="page-calendar">
            <main id="main-content">
                <div className="container">
                    <section aria-labelledby="calendar-title">
                        <h2 id="calendar-title">This Week’s Meal Plan:</h2>
                        <div className="calendar-controls">
                            <button type="button" aria-label="View previous week" onClick={handlePrevWeek}>
                                ← Previous
                            </button>
                            <p id="week-range">
                                <strong>Week of: </strong>
                                <span data-start={weekStart.toISOString().split('T')[0]}>{formatDate(weekStart)}</span> {" - "}
                                <span data-end={addDays(weekStart, 6).toISOString().split('T')[0]}>{formatDate(addDays(weekStart, 6))}</span>
                            </p>
                            <button type="button" aria-label="View next week" onClick={handleNextWeek}>Next →</button>
                        </div>
                    </section>
                    <section aria-labelledby="calendar-title">
                        <table className="meal-calendar">
                            <thead>
                                <tr>
                                    <th scope="col">Mon</th>
                                    <th scope="col">Tue</th>
                                    <th scope="col">Wed</th>
                                    <th scope="col">Thu</th>
                                    <th scope="col">Fri</th>
                                    <th scope="col">Sat</th>
                                    <th scope="col">Sun</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    {["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map(day => {
                                        const key = `${weekStart.toISOString().split('T')[0]}_${day}`;
                                        const dayRecipes = mealPlan[key] || [];
                                        
                                        return (
                                            <td key={day} data-day={day}>
                                                <div className="meal-cell">
                                                    {dayRecipes.length > 0 ? (
                                                        <ul className="meal-cell-list">
                                                            {dayRecipes.map(recipe => (
                                                                <li key={recipe.id} className="meal-cell-recipe">
                                                                    <span>{recipe.name}</span>
                                                                    <button
                                                                        className="meal-cell-remove"
                                                                        onClick={() => handleRemoveRecipeFromDay(day, recipe.id)}
                                                                    >
                                                                        &times;
                                                                    </button>
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    ) : (
                                                        <p className="muted meal-cell-empty">No recipes</p>
                                                    )}
                                                    <button
                                                        className="meal-cell-add"
                                                        onClick={() => {
                                                            setSelectedDay(day);
                                                            setShowAddRecipeModal(true);
                                                        }}
                                                    >
                                                        + Add
                                                    </button>
                                                </div>
                                            </td>
                                        );
                                    })}
                                </tr>
                            </tbody>
                        </table>
                    </section>

                    {/* Shopping List Section */}
                    <section aria-labelledby="shopping-title">
                        <h2 id="shopping-title">Shopping List</h2>
                        <p className="muted">Missing ingredients from your saved recipes</p>
                        <ul className="shopping-list">
                            {shoppingList.length === 0 ? (
                                <li className="empty-message">
                                    <p className="muted">Your shopping list is empty! Missing ingredients from your saved recipes will appear here.</p>
                                    <p className="muted">You can add missing ingredients by recipe with the AI, directly from your saved recipes, or with the add button below.</p>
                                </li>
                            ) : (
                                shoppingList.map(item => (
                                    <li key={item.id} className={item.checked ? "checked" : ""}>
                                        <label>
                                            <input
                                                type="checkbox"
                                                checked={item.checked}
                                                name="shopping-item"
                                                onChange={() => handleToggleItem(item.id)}
                                            />
                                            {item.name}
                                        </label>
                                        {item.neededFor && <span className="recipe-source">
                                            Needed for: {item.neededFor.join(", ")}
                                        </span>}
                                    </li>
                                ))
                            )}
                        </ul>
                        <div className="shopping-actions">
                            <input
                                type="text"
                                placeholder="Add ingredient..."
                                value={newIngredient}
                                onChange={(e) => setNewIngredient(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleAddItem()}
                            />
                            <button type="button" className="btn-add" onClick={handleAddItem}>
                                Add Item
                            </button>
                            <button type="button" className="btn-clear" onClick={() => handleClearList(false)}>
                                Remove Checked Items
                            </button>
                            <button type="button" className="btn-clear" id="clear-all" onClick={() => handleClearList(true)}>
                                Clear Entire List
                            </button>
                        </div>
                    </section>
                </div>

                {showAddRecipeModal && (
                    <div className="overlay-backdrop" onClick={() => setShowAddRecipeModal(false)}>
                        <div className="overlay-content overlay-narrow" onClick={(e) => e.stopPropagation()}>
                            <h3 className="overlay-title">Add recipe to <span className="text-capitalize">{selectedDay}</span></h3>
                            <div className="recipe-picker-list">
                                {savedRecipes.length > 0 ? (
                                    savedRecipes.map((recipe) => (
                                        <button
                                            key={recipe.recipeId}
                                            className="recipe-picker-btn"
                                            onClick={() => handleAddRecipeToDay(selectedDay, recipe.recipeId, recipe.name)}
                                        >
                                            {recipe.name}
                                        </button>
                                    ))
                                ) : (
                                    <p className="muted">No saved recipes found. Create a recipe first!</p>
                                )}
                            </div>
                            <button className="recipe-picker-btn recipe-picker-close" onClick={() => setShowAddRecipeModal(false)}>
                                Cancel
                            </button>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}