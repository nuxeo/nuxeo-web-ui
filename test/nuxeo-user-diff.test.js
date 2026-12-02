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
import '@webcomponents/html-imports/html-imports.min.js';
import { Polymer } from '@polymer/polymer/polymer-legacy.js';
import { fixture, flush, html } from '@nuxeo/testing-helpers';
import '../elements/diff/nuxeo-diff-behavior.js';
import '../elements/diff/nuxeo-diff-styles.js';

// The element under test is a legacy HTML `dom-module` loaded via HTML imports: expose the globals its `<script>`
// registration relies on (Nuxeo.DiffBehavior is set by the import above), then load it through the polyfill.
window.Polymer = Polymer;
const { url } = import.meta;
const base = url.substring(0, url.lastIndexOf('/'));

function loadHtmlImport(href) {
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'import';
    link.href = href;
    link.onload = () => resolve();
    link.onerror = (e) => reject(e);
    document.head.appendChild(link);
  });
}

suite('nuxeo-user-diff', () => {
  // WEBUI-2483: with the user external id enabled (NXP-33313), a user's `id` is a generated UID.
  const UID = '01a230da-1637-759d-a8ae-685d80d3efb0';

  suiteSetup(async () => {
    await loadHtmlImport(`${base}/../elements/diff/elements/nuxeo-user-diff.html`);
    await customElements.whenDefined('nuxeo-user-diff');
  });

  setup(() => {
    // A registered nuxeo-user-tag links to the user page, which needs the app router: keep it out of these tests.
    const UserTag = customElements.get('nuxeo-user-tag');
    if (UserTag) {
      sinon.stub(UserTag.prototype, '_href').returns('');
    }
  });

  const unchangedValueTag = async (originalValue) => {
    const element = await fixture(html`<nuxeo-user-diff .originalValue=${originalValue}></nuxeo-user-diff>`);
    await flush();
    return element.shadowRoot.querySelector('nuxeo-user-tag');
  };

  test('should show the username of an unchanged user whose id is a generated UID', async () => {
    const tag = await unchangedValueTag({
      'entity-type': 'user',
      id: UID,
      name: 'jdoe',
      properties: { username: 'jdoe' },
    });
    expect(tag).to.exist;
    expect(tag.user).to.equal('jdoe');
  });

  test('should fall back to properties.username, then to the id', async () => {
    let tag = await unchangedValueTag({ 'entity-type': 'user', id: UID, properties: { username: 'jdoe' } });
    expect(tag.user).to.equal('jdoe');
    tag = await unchangedValueTag({ 'entity-type': 'user', id: 'jdoe' });
    expect(tag.user).to.equal('jdoe');
  });

  test('should show an unresolved username as-is', async () => {
    const tag = await unchangedValueTag('jdoe');
    expect(tag.user).to.equal('jdoe');
  });
});
