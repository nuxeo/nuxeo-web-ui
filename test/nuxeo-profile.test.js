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
import { I18nBehavior } from '@nuxeo/nuxeo-ui-elements/nuxeo-i18n-behavior.js';

// The element under test is a legacy HTML `dom-module` loaded via HTML imports: expose the globals its `<script>`
// registration relies on, then load it through the polyfill.
window.Polymer = Polymer;
const _nxRoot = typeof globalThis !== 'undefined' ? globalThis : window;
_nxRoot.Nuxeo = _nxRoot.Nuxeo || {};
_nxRoot.Nuxeo.I18nBehavior = _nxRoot.Nuxeo.I18nBehavior || I18nBehavior;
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

suite('nuxeo-profile', () => {
  // WEBUI-2483: with the user external id enabled (NXP-33313), a user's `id` is a generated UID.
  const UID = '01a230da-1637-759d-a8ae-685d80d3efb0';
  const jdoe = { 'entity-type': 'user', id: UID, name: 'jdoe', properties: { username: 'jdoe' } };
  let element;

  suiteSetup(async () => {
    await loadHtmlImport(`${base}/../elements/nuxeo-profile.html`);
    await customElements.whenDefined('nuxeo-profile');
  });

  setup(async () => {
    // nuxeo-user-profile, when another suite registered it, fetches the profile as soon as it gets a username.
    const UserProfile = customElements.get('nuxeo-user-profile');
    if (UserProfile) {
      sinon.stub(UserProfile.prototype, '_fetch');
    }
    element = await fixture(html`<nuxeo-profile></nuxeo-profile>`);
  });

  suite('_username', () => {
    test('should return the username of a user whose id is a generated UID', () => {
      expect(element._username(jdoe)).to.equal('jdoe');
    });

    test('should fall back to properties.username, then to the id', () => {
      expect(element._username({ 'entity-type': 'user', id: UID, properties: { username: 'jdoe' } })).to.equal('jdoe');
      expect(element._username({ 'entity-type': 'user', id: 'jdoe' })).to.equal('jdoe');
    });

    test('should return nothing without a user', () => {
      expect(element._username(undefined)).to.be.undefined;
    });
  });

  test('should pass the username to the user profile', async () => {
    element.user = jdoe;
    await flush();
    expect(element.shadowRoot.querySelector('nuxeo-user-profile').username).to.equal('jdoe');
  });
});
