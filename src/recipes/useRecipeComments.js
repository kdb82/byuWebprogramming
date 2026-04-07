import { useState, useCallback } from "react";
import { getRecipeComments, postRecipeComment } from "../apiRequest";

export function useRecipeComments() {
    const [commentsByRecipe, setCommentsByRecipe] = useState({});
    const [commentsLoadingByRecipe, setCommentsLoadingByRecipe] = useState({});
    const [commentInputByRecipe, setCommentInputByRecipe] = useState({});
    const [replyTargetByRecipe, setReplyTargetByRecipe] = useState({});

    const loadRecipeComments = useCallback(async (recipeId, options = {}) => {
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
                console.error("Failed to load comments:", error);
            }
        } finally {
            if (!silent) {
                setCommentsLoadingByRecipe((prev) => ({ ...prev, [recipeId]: false }));
            }
        }
    }, []);

    const handleSubmitComment = useCallback(async (recipeId) => {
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
            console.error("Failed to post comment:", error);
        }
    }, [commentInputByRecipe, replyTargetByRecipe, loadRecipeComments]);

    const setCommentInput = useCallback((recipeId, value) => {
        setCommentInputByRecipe((prev) => ({ ...prev, [recipeId]: value }));
    }, []);

    const setReplyTarget = useCallback((recipeId, commentKey) => {
        setReplyTargetByRecipe((prev) => ({ ...prev, [recipeId]: commentKey }));
    }, []);

    const clearReplyTarget = useCallback((recipeId) => {
        setReplyTargetByRecipe((prev) => ({ ...prev, [recipeId]: null }));
    }, []);

    return {
        commentsByRecipe,
        commentsLoadingByRecipe,
        commentInputByRecipe,
        replyTargetByRecipe,
        loadRecipeComments,
        handleSubmitComment,
        setCommentInput,
        setReplyTarget,
        clearReplyTarget,
    };
}
