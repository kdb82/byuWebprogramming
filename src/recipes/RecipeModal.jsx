import React from "react";
import { calculateMissingIngredientsFromPantry } from "./recipeUtils";

export function RecipeModal({
    recipe,
    isOwner,
    pantryItems,
    onDelete,
    onAddToCalendar,
    onSaveIngredients,
}) {
    const missing = calculateMissingIngredientsFromPantry(recipe.ingredients, pantryItems);

    return (
        <div
            className="modal fade"
            id={`recipeModal-${recipe.recipeId}`}
            tabIndex="-1"
            aria-hidden="true"
            data-bs-focus="false"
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
                            <p className="text-muted mb-3">
                                {isOwner ? "Shared by You" : `Shared by ${recipe.sharedBy}`}
                                {recipe.time ? ` • ${recipe.time} minutes` : ""}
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
                        </div>
                        <div className="modal-footer">
                            <button
                                type="button"
                                className="btn btn-outline-secondary"
                                data-bs-dismiss="modal"
                            >
                                Close
                            </button>
                            {missing.length > 0 ? (
                                <button
                                    className="btn btn-primary"
                                    onClick={() => onSaveIngredients(missing, recipe.name, recipe.recipeId)}
                                >
                                    Add Missing to Shopping List
                                </button>
                            ) : null}
                            <button
                                type="button"
                                className="btn btn-success"
                                style={{ backgroundColor: "#b6d6b7", borderColor: "white" }}
                                onClick={() => onAddToCalendar(recipe)}
                            >
                                Add to Calendar
                            </button>
                            {onDelete ? (
                                <button
                                    type="button"
                                    className="btn btn-danger delete-recipe"
                                    onClick={async () => {
                                        const deleted = await onDelete(recipe.recipeId, recipe.name);
                                        if (deleted) {
                                            const modal = bootstrap.Modal.getInstance(
                                                document.getElementById(`recipeModal-${recipe.recipeId}`)
                                            );
                                            if (modal) modal.hide();
                                        }
                                    }}
                                >
                                    Delete
                                </button>
                            ) : null}
                        </div>
                    </div>
                </div>
            </div>
    );
}
