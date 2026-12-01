/**
@license
©2023 Hyland Software, Inc. and its affiliates. All rights reserved.
All Hyland product names are registered or unregistered trademarks of Hyland Software, Inc. or its affiliates.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

/**
 * Returns the username of a user entity, or the given value as-is when it is already a username (a string).
 *
 * WEBUI-2483: when the user and group external id is enabled (NXP-33313, the default on LTS 2027), the `id` of a
 * user entity is a generated UID, while the server keeps storing usernames (workflow initiator, `dc:creator`, ACEs,
 * ...). Compare users, or key anything on a user, by this name rather than by `id`. `id` remains the last fallback: it
 * is the username when the external id is disabled.
 */
export function getUsername(user) {
  if (!user || typeof user === 'string') {
    return user;
  }
  return user.name || (user.properties && user.properties.username) || user.id;
}
