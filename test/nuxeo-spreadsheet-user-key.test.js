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
import { getEntityKey, getEntityName } from '../addons/nuxeo-spreadsheet/app/ui/editors/user-key.js';

// WEBUI-2483: with the user and group external id enabled (NXP-33313), the `id` of a user or group is a generated UID.
const USER_UID = '01a230da-1637-759d-a8ae-685d80d3efb0';
const GROUP_UID = '01a230d9-a5d4-723f-8016-493bb450b836';

// A user and a group as a document property resolves them (`fetch-document: properties`).
const fetchedUser = () => {
  return {
    'entity-type': 'user',
    id: USER_UID,
    name: 'jdoe',
    properties: { username: 'jdoe', firstName: 'Jane', lastName: 'Doe' },
  };
};
const fetchedGroup = () => {
  return {
    'entity-type': 'group',
    id: GROUP_UID,
    groupname: 'members',
    grouplabel: 'Members group',
    properties: { groupname: 'members', grouplabel: 'Members group' },
  };
};

suite('nuxeo-spreadsheet user key', () => {
  suite('getEntityName', () => {
    test('returns the username of a user whose id is a generated UID', () => {
      expect(getEntityName(fetchedUser())).to.equal('jdoe');
    });

    test('falls back to properties.username, then to the id of a user', () => {
      expect(getEntityName({ 'entity-type': 'user', id: USER_UID, properties: { username: 'jdoe' } })).to.equal('jdoe');
      expect(getEntityName({ 'entity-type': 'user', id: 'jdoe' })).to.equal('jdoe');
    });

    test('returns the group name of a group whose id is a generated UID', () => {
      expect(getEntityName(fetchedGroup())).to.equal('members');
    });

    test('falls back to properties.groupname, then to the id of a group', () => {
      expect(getEntityName({ 'entity-type': 'group', id: GROUP_UID, properties: { groupname: 'members' } })).to.equal(
        'members',
      );
      expect(getEntityName({ 'entity-type': 'group', id: 'members' })).to.equal('members');
    });

    test('returns the name of UserGroup.Suggestion entries, whose id is already the name', () => {
      const user = { 'entity-type': 'user', id: 'jdoe', username: 'jdoe', prefixed_id: 'user:jdoe' };
      const group = { 'entity-type': 'group', id: 'members', groupname: 'members', prefixed_id: 'group:members' };
      expect(getEntityName(user)).to.equal('jdoe');
      expect(getEntityName(group)).to.equal('members');
    });
  });

  suite('getEntityKey', () => {
    test('prefixes the name with the entity type', () => {
      expect(getEntityKey(fetchedUser())).to.equal('user:jdoe');
      expect(getEntityKey(fetchedGroup())).to.equal('group:members');
    });

    test('keeps the key of entities whose id is the name', () => {
      expect(getEntityKey({ 'entity-type': 'user', id: 'jdoe' })).to.equal('user:jdoe');
      expect(getEntityKey({ 'entity-type': 'group', id: 'members' })).to.equal('group:members');
    });
  });
});
