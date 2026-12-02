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
import { fixture, flush, html } from '@nuxeo/testing-helpers';
import '../elements/nuxeo-document-creation-stats/nuxeo-document-creation-stats.js';

suite('nuxeo-document-creation-stats', () => {
  // WEBUI-2483: with the user external id enabled (NXP-33313), a user's `id` is a generated UID.
  const UID = '01a230da-1637-759d-a8ae-685d80d3efb0';
  const USERNAME = 'webui2483-stats-user';
  let storageName;

  const connectAs = async (user) => {
    const NuxeoConnection = customElements.get('nuxeo-connection');
    const connect = sinon.stub(NuxeoConnection.prototype, 'connect').resolves(user);
    try {
      const el = await fixture(html`<nuxeo-document-creation-stats></nuxeo-document-creation-stats>`);
      await flush();
      storageName = el.name;
      return el;
    } finally {
      connect.restore();
    }
  };

  const expectedName = (el) => {
    const { repositoryName } = el.$.nxcon;
    return [USERNAME, ...(repositoryName ? [repositoryName] : []), 'document-creation-stats'].join('-');
  };

  teardown(() => {
    if (storageName) {
      localStorage.removeItem(storageName);
      storageName = null;
    }
  });

  suite('storage name', () => {
    test('should be keyed on the username when the user id is a generated UID', async () => {
      const el = await connectAs({
        'entity-type': 'user',
        id: UID,
        name: USERNAME,
        properties: { username: USERNAME },
      });
      expect(el.name).to.equal(expectedName(el));
      expect(el.name).to.not.contain(UID);
    });

    test('should be keyed on the id when it is the username', async () => {
      const el = await connectAs({ 'entity-type': 'user', id: USERNAME, properties: { username: USERNAME } });
      expect(el.name).to.equal(expectedName(el));
    });
  });
});
