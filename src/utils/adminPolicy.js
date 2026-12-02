export const deletionBlockReason = ({ actorId, targetId, targetRole }) => {
  if (actorId === targetId) return 'You cannot delete your own account';
  if (targetRole === 'admin') return 'Administrator accounts cannot be deleted';
  return null;
};
