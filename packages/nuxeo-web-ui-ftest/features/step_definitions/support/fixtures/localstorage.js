import { After } from '@cucumber/cucumber';

/* global document, localStorage  */
// cleans up local storage fo the current user
After({ tags: '@cleanupLocalStorage' }, () =>
  browser.execute(() => {
    const app = document.querySelector('nuxeo-app');
    if (!app || !app.currentUser) return;
    // Web UI keys the user's local storage on the username, not on the `id`, which is a generated UID when the user
    // external id is enabled (WEBUI-2483).
    const user = app.currentUser;
    const username = user.name || (user.properties && user.properties.username) || user.id;
    Object.keys(localStorage).forEach((storage) => {
      if (storage.startsWith(`${username}-`)) {
        localStorage.removeItem(storage);
      }
    });
  }),
);
