const STORAGE_KEY_PREFIX = "estimate-builder:mimi-enabled";

export const MIMI_PREFERENCE_CHANGE_EVENT = "estimate-builder:mimi-preference-change";

const storageKeyForUser = (userId) => `${STORAGE_KEY_PREFIX}:${userId}`;

export const readMimiEnabledPreference = (userId) => {
  if (userId === undefined || userId === null) return true;
  return localStorage.getItem(storageKeyForUser(userId)) !== "false";
};

export const writeMimiEnabledPreference = (userId, enabled) => {
  if (userId === undefined || userId === null) {
    throw new Error("Unable to save Mimi preference without a signed-in user.");
  }
  localStorage.setItem(storageKeyForUser(userId), String(Boolean(enabled)));
  window.dispatchEvent(new Event(MIMI_PREFERENCE_CHANGE_EVENT));
};
