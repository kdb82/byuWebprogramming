export function normalizeIngredientForMatch(value) {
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

export function ingredientMatches(pantryValue, recipeValue) {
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

export function calculateMissingIngredientsFromPantry(recipeIngredients, pantryItems) {
    if (!Array.isArray(recipeIngredients) || recipeIngredients.length === 0) return [];
    if (!Array.isArray(pantryItems) || pantryItems.length === 0) return recipeIngredients;

    return recipeIngredients.filter(
        (ingredient) => !pantryItems.some((item) => ingredientMatches(item.name, ingredient))
    );
}

export function buildCommentTree(comments) {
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
