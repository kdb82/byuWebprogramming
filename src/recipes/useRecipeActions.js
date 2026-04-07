import { useState, useCallback } from "react";
import { apiRequest } from "../apiRequest";

export function useRecipeActions() {
    const [shoppingListMessage, setShoppingListMessage] = useState("");
    const [showDaySelector, setShowDaySelector] = useState(false);
    const [selectedRecipeForCalendar, setSelectedRecipeForCalendar] = useState(null);

    const handleSaveIngredients = useCallback(async (missingIngredients, recipeName, recipeId) => {
        try {
            let ingredientsList;
            if (Array.isArray(missingIngredients)) {
                ingredientsList = missingIngredients;
            } else if (typeof missingIngredients === "string") {
                ingredientsList = missingIngredients.split(",").map((i) => i.trim());
            } else {
                throw new Error("Invalid ingredients format");
            }

            if (ingredientsList.length === 0) {
                setShoppingListMessage("No ingredients to add");
                setTimeout(() => setShoppingListMessage(""), 3000);
                return;
            }

            const shoppingResponse = await apiRequest("/api/shopping-list", { method: "GET" });
            const shoppingList = Array.isArray(shoppingResponse.items) ? shoppingResponse.items : [];

            const addedIngredients = [];
            ingredientsList.forEach((ingredient) => {
                const existingItem = shoppingList.find(
                    (item) => item.name.toLowerCase() === ingredient.toLowerCase()
                );

                if (!existingItem) {
                    shoppingList.push({
                        id: `recipe_${Date.now()}_${Math.random()}`,
                        name: ingredient,
                        checked: false,
                        neededFor: [recipeName],
                    });
                    addedIngredients.push(ingredient);
                } else {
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
                setShoppingListMessage("Already added to shopping list");
            } else {
                setShoppingListMessage(`✓ Added ${addedIngredients.length} items to shopping list`);
            }
            setTimeout(() => setShoppingListMessage(""), 3000);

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
    }, []);

    const handleAddRecipeToCalendar = useCallback(async (day) => {
        if (!selectedRecipeForCalendar) return;

        const recipe = selectedRecipeForCalendar;

        const today = new Date();
        const currentDay = today.getDay();
        const diff = today.getDate() - currentDay + (currentDay === 0 ? -6 : 1);
        const weekStart = new Date(today.setDate(diff));

        const key = `${weekStart.toISOString().split("T")[0]}_${day}`;

        const mealPlanResponse = await apiRequest("/api/meal-plan", { method: "GET" });
        const mealPlan =
            mealPlanResponse.plan && typeof mealPlanResponse.plan === "object"
                ? mealPlanResponse.plan
                : {};

        if (!mealPlan[key]) {
            mealPlan[key] = [];
        }

        if (!mealPlan[key].some((r) => r.id === recipe.recipeId)) {
            mealPlan[key].push({ id: recipe.recipeId, name: recipe.name });
        }

        await apiRequest("/api/meal-plan", {
            method: "PUT",
            body: JSON.stringify({ plan: mealPlan }),
        });
        setShoppingListMessage(`✓ Added "${recipe.name}" to ${day}`);
        setTimeout(() => setShoppingListMessage(""), 3000);

        const modalElement = document.getElementById(`recipeModal-${recipe.recipeId}`);
        if (modalElement) {
            const bootstrapModal = bootstrap.Modal.getInstance(modalElement);
            if (bootstrapModal) bootstrapModal.hide();
        }

        setShowDaySelector(false);
        setSelectedRecipeForCalendar(null);
    }, [selectedRecipeForCalendar]);

    const openDaySelector = useCallback((recipe) => {
        setSelectedRecipeForCalendar(recipe);
        setShowDaySelector(true);
    }, []);

    const closeDaySelector = useCallback(() => {
        setShowDaySelector(false);
        setSelectedRecipeForCalendar(null);
    }, []);

    return {
        shoppingListMessage,
        setShoppingListMessage,
        showDaySelector,
        selectedRecipeForCalendar,
        handleSaveIngredients,
        handleAddRecipeToCalendar,
        openDaySelector,
        closeDaySelector,
    };
}
