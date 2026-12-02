/*
 * ©2023 Hyland Software, Inc. and its affiliates. All rights reserved.
 * All Hyland product names are registered or unregistered trademarks of Hyland Software, Inc. or its affiliates.
 *
 * This program and the accompanying materials are made available under the terms of the GNU Lesser General Public
 * License (LGPL) version 2.1.
 */

/**
 * Returns the name of a user or group entity: the username of a user, the group name of a group.
 *
 * WEBUI-2483: when the user and group external id is enabled (NXP-33313, the default on LTS 2027), the `id` of a user
 * or group entity is a generated UID, while documents keep storing usernames and group names. `id` remains the last
 * fallback: it is the name when the external id is disabled, and it is the name in `UserGroup.Suggestion` entries.
 */
export function getEntityName(entity) {
  if (entity['entity-type'] === 'group') {
    return entity.groupname || (entity.properties && entity.properties.groupname) || entity.id;
  }
  if (entity['entity-type'] === 'user') {
    return entity.name || (entity.properties && entity.properties.username) || entity.id;
  }
  return entity.id;
}

/**
 * Returns the prefixed key of a user or group entity (`user:<username>`, `group:<group name>`), under which the
 * spreadsheet caches its label and which a copied cell carries.
 */
export function getEntityKey(entity) {
  return `${entity['entity-type']}:${getEntityName(entity)}`;
}
