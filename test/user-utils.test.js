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
import { getUsername } from '../elements/user-utils.js';

// WEBUI-2483: with the user external id enabled (NXP-33313), a user's `id` is a generated UID.
const UID = '01a230da-1637-759d-a8ae-685d80d3efb0';

suite('user-utils', () => {
  suite('getUsername', () => {
    test('returns the name of a user whose id is a generated UID', () => {
      const user = { 'entity-type': 'user', id: UID, name: 'jdoe', properties: { username: 'jdoe' } };
      expect(getUsername(user)).to.equal('jdoe');
    });

    test('falls back to properties.username when the entity has no name', () => {
      expect(getUsername({ 'entity-type': 'user', id: UID, properties: { username: 'jdoe' } })).to.equal('jdoe');
    });

    test('falls back to the id, which is the username when the external id is disabled', () => {
      expect(getUsername({ 'entity-type': 'user', id: 'jdoe' })).to.equal('jdoe');
      expect(getUsername({ 'entity-type': 'user', id: 'jdoe', properties: {} })).to.equal('jdoe');
    });

    test('returns a username string as-is', () => {
      expect(getUsername('jdoe')).to.equal('jdoe');
    });

    test('returns an empty value as-is', () => {
      expect(getUsername(undefined)).to.be.undefined;
      expect(getUsername(null)).to.be.null;
      expect(getUsername('')).to.equal('');
    });
  });
});
