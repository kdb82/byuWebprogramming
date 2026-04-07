import React from "react";
import "./CommentPanel.css";
import { useRecipeComments } from "./useRecipeComments";
import { buildCommentTree } from "./recipeUtils";
import { useAuth } from "../global_components/AuthContext";

export function CommentPanel({ recipeId, isOpen, onClose }) {
    const { currentUser } = useAuth();
    const {
        commentsByRecipe,
        commentsLoadingByRecipe,
        commentInputByRecipe,
        replyTargetByRecipe,
        loadRecipeComments,
        handleSubmitComment,
        setCommentInput,
        setReplyTarget,
        clearReplyTarget,
    } = useRecipeComments();

    React.useEffect(() => {
        if (isOpen && recipeId) {
            loadRecipeComments(recipeId);
        }
    }, [isOpen, recipeId, loadRecipeComments]);

    const comments = commentsByRecipe[recipeId] || [];
    const commentTree = buildCommentTree(comments);
    const isLoading = Boolean(commentsLoadingByRecipe[recipeId]);
    const replyTarget = replyTargetByRecipe[recipeId];

    const getCommentAuthor = (userId, explicitUsername) => {
        if (explicitUsername) return explicitUsername;
        if (!userId) return "Friend";
        if (currentUser?.id === userId) return "You";
        return "Friend";
    };

    const renderCommentNodes = (nodes, depth = 0) => {
        return nodes.map((comment) => (
            <li
                key={comment._commentKey}
                className="comment-panel-item"
                style={{ marginLeft: depth ? `${Math.min(depth * 1, 2.5)}rem` : "0" }}
            >
                <div className="comment-panel-meta">
                    <strong>{getCommentAuthor(comment.userId, comment.authorUsername)}</strong>
                    <span>{comment.createdAt ? new Date(comment.createdAt).toLocaleString() : ""}</span>
                </div>
                <p>{comment.text}</p>
                <button
                    type="button"
                    className="comment-panel-reply-btn"
                    onClick={() => setReplyTarget(recipeId, comment._commentKey)}
                >
                    Reply
                </button>
                {Array.isArray(comment.replies) && comment.replies.length > 0 ? (
                    <ul className="comment-panel-list">
                        {renderCommentNodes(comment.replies, depth + 1)}
                    </ul>
                ) : null}
            </li>
        ));
    };

    return (
        <div className={`comment-panel-overlay ${isOpen ? "open" : ""}`} onClick={onClose}>
            <div className={`comment-panel ${isOpen ? "open" : ""}`} onClick={(e) => e.stopPropagation()}>
                <div className="comment-panel-header">
                    <h5>Comments</h5>
                    <button type="button" className="comment-panel-close" onClick={onClose} aria-label="Close comments">
                        <i className="bi bi-x-lg"></i>
                    </button>
                </div>
                <div className="comment-panel-body">
                    {isLoading ? (
                        <p className="muted">Loading comments...</p>
                    ) : (
                        <ul className="comment-panel-list">
                            {commentTree.length === 0 ? (
                                <li className="muted">No comments yet. Start the conversation.</li>
                            ) : (
                                renderCommentNodes(commentTree)
                            )}
                        </ul>
                    )}
                </div>
                <div className="comment-panel-compose">
                    {replyTarget ? (
                        <p className="muted comment-panel-reply-indicator">
                            Replying to a comment.{" "}
                            <button type="button" className="comment-panel-reply-btn" onClick={() => clearReplyTarget(recipeId)}>
                                Cancel reply
                            </button>
                        </p>
                    ) : null}
                    <textarea
                        value={commentInputByRecipe[recipeId] || ""}
                        placeholder="Add a comment..."
                        onChange={(e) => setCommentInput(recipeId, e.target.value)}
                    />
                    <button
                        type="button"
                        className="comment-panel-submit"
                        onClick={() => handleSubmitComment(recipeId)}
                    >
                        Post Comment
                    </button>
                </div>
            </div>
        </div>
    );
}
