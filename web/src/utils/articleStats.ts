export function countArticleComments(
  comments?: ReadonlyArray<{ replies?: ReadonlyArray<unknown> | null }> | null
): number {
  if (!Array.isArray(comments) || comments.length === 0) return 0;

  let total = 0;
  for (const comment of comments) {
    total += 1;
    if (Array.isArray(comment?.replies)) {
      total += comment.replies.length;
    }
  }
  return total;
}
