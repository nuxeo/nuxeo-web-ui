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
import { fixture, flush, html, login } from '@nuxeo/testing-helpers';
import '../elements/nuxeo-admin/nuxeo-announcement-management.js';
import {
  ANNOUNCEMENT_DIRECTORY_PATH,
  ANNOUNCEMENT_ENTRY_PATH,
  ANNOUNCEMENT_MAX_LENGTH,
  ANNOUNCEMENT_UPDATED_EVENT,
} from '../elements/nuxeo-app/nuxeo-announcement.js';

/** Builds the directory listing the server answers with when the announcement entry exists. */
const listing = (properties) => {
  return { entries: [{ id: 'announcement', properties }] };
};

suite('nuxeo-announcement-management', () => {
  let server;
  let element;

  setup(async () => {
    server = await login();
    element = await fixture(html`<nuxeo-announcement-management></nuxeo-announcement-management>`);
    sinon.stub(element, 'i18n').callsFake((key) => key);
    sinon.stub(element, 'notify');
    await flush();
  });

  teardown(() => {
    server.restore();
  });

  suite('refresh', () => {
    test('loads the existing announcement into the form', async () => {
      sinon.stub(element.$.announcement, 'get').resolves({
        id: 'announcement',
        properties: { enabled: true, message: 'Maintenance', linkUrl: 'https://x.test', linkLabel: 'Info' },
      });
      await element.refresh();
      expect(element._exists).to.be.true;
      expect(element._entry).to.deep.equal({
        enabled: true,
        message: 'Maintenance',
        linkUrl: 'https://x.test',
        linkLabel: 'Info',
      });
    });

    test('starts from an empty announcement when none exists yet', async () => {
      sinon.stub(element.$.announcement, 'get').resolves({ entries: [] });
      await element.refresh();
      expect(element._exists).to.be.false;
      expect(element._entry).to.deep.equal({ enabled: false, message: '', linkUrl: '', linkLabel: '' });
      expect(element.notify).to.not.have.been.called;
    });

    test('still treats a 404 as no announcement', async () => {
      sinon.stub(element.$.announcement, 'get').rejects({ status: 404 });
      await element.refresh();
      expect(element._exists).to.be.false;
      expect(element.notify).to.not.have.been.called;
    });

    test('ignores listing entries other than the reserved announcement', async () => {
      sinon.stub(element.$.announcement, 'get').resolves({ entries: [{ id: 'other', properties: { message: 'x' } }] });
      await element.refresh();
      expect(element._exists).to.be.false;
      expect(element._entry.message).to.equal('');
    });

    test('reads the directory listing rather than the entry by id', async () => {
      sinon.stub(element.$.announcement, 'get').resolves(listing({}));
      await element.refresh();
      expect(element.$.announcement.path).to.equal(ANNOUNCEMENT_DIRECTORY_PATH);
    });

    test('disables the form while loading and re-enables it once settled', async () => {
      let resolve;
      sinon.stub(element.$.announcement, 'get').returns(
        new Promise((r) => {
          resolve = r;
        }),
      );
      const pending = element.refresh();
      expect(element._loading).to.be.true;
      resolve(listing({}));
      await pending;
      expect(element._loading).to.be.false;
    });

    test('stops loading when the lookup fails', async () => {
      sinon.stub(element.$.announcement, 'get').rejects(new Error('boom'));
      await element.refresh();
      expect(element._loading).to.be.false;
    });

    test('keeps the form disabled when the lookup fails for a reason other than a 404', async () => {
      sinon.stub(element.$.announcement, 'get').rejects({ status: 500 });
      await element.refresh();
      // Existence is unknown, so saving must not be offered: a POST of the reserved id would
      // return a 409 rather than update the announcement that may already be there.
      expect(element._loadFailed).to.be.true;
      expect(element._busy).to.be.true;
    });

    test('does not wipe the form when the lookup fails for a reason other than a 404', async () => {
      sinon.stub(element.$.announcement, 'get').rejects({ status: 500 });
      element._exists = true;
      element._entry = { enabled: true, message: 'Keep me', linkUrl: '', linkLabel: '' };
      await element.refresh();
      expect(element._exists).to.be.true;
      expect(element._entry.message).to.equal('Keep me');
    });

    test('clears the failed state once a later lookup succeeds', async () => {
      const get = sinon.stub(element.$.announcement, 'get');
      get.onFirstCall().rejects({ status: 500 });
      get.onSecondCall().resolves(listing({ enabled: true, message: 'Back' }));
      await element.refresh();
      expect(element._busy).to.be.true;
      await element.refresh();
      expect(element._loadFailed).to.be.false;
      expect(element._busy).to.be.false;
      expect(element._entry.message).to.equal('Back');
    });

    test('notifies the user when loading fails', async () => {
      sinon.stub(element.$.announcement, 'get').rejects(new Error('boom'));
      await element.refresh();
      expect(element.notify).to.have.been.calledOnce;
      expect(element.notify).to.have.been.calledWith({
        message: 'LABEL.ERROR: announcementManagement.errorLoading',
      });
    });

    test('is triggered when the page becomes visible', async () => {
      const refresh = sinon.stub(element, 'refresh').resolves();
      element.visible = true;
      expect(refresh).to.have.been.calledOnce;
    });

    test('keeps the newest response when overlapping refreshes settle out of order', async () => {
      const resolvers = [];
      sinon.stub(element.$.announcement, 'get').callsFake(
        () =>
          new Promise((resolve) => {
            resolvers.push(resolve);
          }),
      );
      const first = element.refresh();
      const second = element.refresh();
      resolvers[1](listing({ enabled: true, message: 'Newest' }));
      resolvers[0](listing({ enabled: true, message: 'Stale' }));
      await Promise.all([first, second]);
      expect(element._entry.message).to.equal('Newest');
    });

    test('does not report an aborted superseded refresh', async () => {
      let rejectFirst;
      sinon
        .stub(element.$.announcement, 'get')
        .onFirstCall()
        .returns(
          new Promise((resolve, reject) => {
            rejectFirst = reject;
          }),
        );
      element.$.announcement.get.onSecondCall().resolves(listing({}));
      const first = element.refresh();
      const second = element.refresh();
      rejectFirst({ name: 'AbortError' });
      await Promise.all([first, second]);
      expect(element.notify).to.not.have.been.called;
    });
  });

  suite('message length', () => {
    test('clamps the message to what the directory column can store', async () => {
      element.set('_entry.message', 'a'.repeat(ANNOUNCEMENT_MAX_LENGTH + 100));
      await flush();
      expect(element._entry.message).to.have.lengthOf(ANNOUNCEMENT_MAX_LENGTH);
      expect(element._messageLength).to.equal(ANNOUNCEMENT_MAX_LENGTH);
    });

    test('does not split a supplementary character when clamping', async () => {
      // The emoji straddles the limit: naive slicing keeps only its leading surrogate.
      element.set('_entry.message', `${'a'.repeat(ANNOUNCEMENT_MAX_LENGTH - 1)}🚧b`);
      await flush();
      expect(element._entry.message).to.equal('a'.repeat(ANNOUNCEMENT_MAX_LENGTH - 1));
      expect(element._entry.message).to.not.match(/[\ud800-\udbff]/);
    });

    test('keeps a supplementary character that fits whole', async () => {
      element.set('_entry.message', `${'a'.repeat(ANNOUNCEMENT_MAX_LENGTH - 2)}🚧b`);
      await flush();
      expect(element._entry.message).to.equal(`${'a'.repeat(ANNOUNCEMENT_MAX_LENGTH - 2)}🚧`);
    });

    test('keeps a message that is exactly at the limit', async () => {
      element.set('_entry.message', 'a'.repeat(ANNOUNCEMENT_MAX_LENGTH));
      await flush();
      expect(element._entry.message).to.have.lengthOf(ANNOUNCEMENT_MAX_LENGTH);
    });

    test('reports the current length for the counter', async () => {
      element.set('_entry.message', 'Maintenance');
      await flush();
      expect(element._messageLength).to.equal('Maintenance'.length);
    });

    test('clears a pending validation error as soon as the message is edited', async () => {
      element._messageInvalid = true;
      element._messageError = 'boom';
      element.set('_entry.message', 'Maintenance');
      await flush();
      expect(element._messageInvalid).to.be.false;
      expect(element._messageError).to.equal('');
    });
  });

  suite('_save', () => {
    setup(() => {
      sinon.stub(element.$.form, 'validate').returns(true);
    });

    test('creates the announcement when it does not exist yet', async () => {
      element._exists = false;
      element._entry = { enabled: true, message: ' Maintenance ', linkUrl: '', linkLabel: '' };
      const post = sinon.stub(element.$.announcement, 'post').resolves();
      await element._save();
      expect(element.$.announcement.path).to.equal(ANNOUNCEMENT_DIRECTORY_PATH);
      expect(post).to.have.been.calledOnce;
      expect(element.$.announcement.data.properties.message).to.equal('Maintenance');
      expect(element._exists).to.be.true;
    });

    test('updates the announcement when it already exists', async () => {
      element._exists = true;
      element._entry = { enabled: false, message: 'Maintenance', linkUrl: '', linkLabel: '' };
      const put = sinon.stub(element.$.announcement, 'put').resolves();
      await element._save();
      expect(element.$.announcement.path).to.equal(ANNOUNCEMENT_ENTRY_PATH);
      expect(put).to.have.been.calledOnce;
    });

    test('notifies the banner once saved', async () => {
      element._exists = true;
      element._entry = { enabled: true, message: 'Maintenance', linkUrl: '', linkLabel: '' };
      sinon.stub(element.$.announcement, 'put').resolves();
      const listener = sinon.spy();
      document.addEventListener(ANNOUNCEMENT_UPDATED_EVENT, listener);
      await element._save();
      document.removeEventListener(ANNOUNCEMENT_UPDATED_EVENT, listener);
      expect(listener).to.have.been.calledOnce;
    });

    test('notifies the user and keeps the form when saving fails', async () => {
      element._exists = true;
      element._entry = { enabled: true, message: 'Maintenance', linkUrl: '', linkLabel: '' };
      sinon.stub(element.$.announcement, 'put').rejects(new Error('boom'));
      await element._save();
      expect(element.notify).to.have.been.calledOnce;
      expect(element.notify).to.have.been.calledWith({
        message: 'LABEL.ERROR: announcementManagement.errorSaving',
      });
      expect(element._saving).to.be.false;
    });

    test('prevents a second save while the first is in flight', async () => {
      let resolve;
      element._exists = true;
      element._entry = { enabled: true, message: 'Maintenance', linkUrl: '', linkLabel: '' };
      const put = sinon.stub(element.$.announcement, 'put').returns(
        new Promise((r) => {
          resolve = r;
        }),
      );
      const first = element._save();
      const second = element._save();
      expect(put).to.have.been.calledOnce;
      expect(element._saving).to.be.true;
      resolve();
      await Promise.all([first, second]);
      expect(element._saving).to.be.false;
    });

    test('does not refresh while a save is in flight', async () => {
      let resolve;
      element._exists = true;
      element._entry = { enabled: true, message: 'Maintenance', linkUrl: '', linkLabel: '' };
      sinon.stub(element.$.announcement, 'put').returns(
        new Promise((r) => {
          resolve = r;
        }),
      );
      const get = sinon.stub(element.$.announcement, 'get');
      const save = element._save();
      await element.refresh();
      expect(get).to.not.have.been.called;
      resolve();
      await save;
    });

    test('does not report an aborted save', async () => {
      element._exists = true;
      element._entry = { enabled: true, message: 'Maintenance', linkUrl: '', linkLabel: '' };
      sinon.stub(element.$.announcement, 'put').rejects({ name: 'AbortError' });
      await element._save();
      expect(element.notify).to.not.have.been.called;
      expect(element._saving).to.be.false;
    });

    test('rejects an enabled announcement without a message', async () => {
      element._entry = { enabled: true, message: '   ', linkUrl: '', linkLabel: '' };
      const put = sinon.stub(element.$.announcement, 'put');
      const post = sinon.stub(element.$.announcement, 'post');
      await element._save();
      expect(put).to.not.have.been.called;
      expect(post).to.not.have.been.called;
      expect(element._messageInvalid).to.be.true;
    });

    test('saves a clamped message when more than the limit was typed', async () => {
      element._exists = false;
      element.set('_entry.enabled', true);
      element.set('_entry.message', 'a'.repeat(ANNOUNCEMENT_MAX_LENGTH + 1));
      await flush();
      const post = sinon.stub(element.$.announcement, 'post').resolves();
      await element._save();
      expect(post).to.have.been.calledOnce;
      expect(element.$.announcement.data.properties.message).to.have.lengthOf(ANNOUNCEMENT_MAX_LENGTH);
      expect(element._messageInvalid).to.be.false;
    });

    test('still refuses an over-long message that bypassed the clamp', async () => {
      // direct mutation, so Polymer never notifies the observer that applies the limit
      element._entry.message = 'a'.repeat(ANNOUNCEMENT_MAX_LENGTH + 1);
      element._entry.enabled = true;
      const post = sinon.stub(element.$.announcement, 'post');
      const put = sinon.stub(element.$.announcement, 'put');
      await element._save();
      expect(post).to.not.have.been.called;
      expect(put).to.not.have.been.called;
      expect(element._messageInvalid).to.be.true;
    });

    test('rejects an unsafe link', async () => {
      // eslint-disable-next-line no-script-url
      element._entry = { enabled: true, message: 'Maintenance', linkUrl: 'javascript:alert(1)', linkLabel: '' };
      const post = sinon.stub(element.$.announcement, 'post');
      await element._save();
      expect(post).to.not.have.been.called;
      expect(element.notify).to.have.been.calledOnce;
    });

    test('allows turning the banner off with an empty message', async () => {
      element._exists = true;
      element._entry = { enabled: false, message: '', linkUrl: '', linkLabel: '' };
      const put = sinon.stub(element.$.announcement, 'put').resolves();
      await element._save();
      expect(put).to.have.been.calledOnce;
      expect(element._messageInvalid).to.be.false;
    });

    test('lets the banner be turned off even when the stored link is unsafe', async () => {
      element._exists = true;
      // An unsafe link can reach the directory through REST; the banner tolerates it by dropping
      // the link, so validation must not block the one action that makes it harmless.
      // eslint-disable-next-line no-script-url
      element._entry = { enabled: false, message: 'Maintenance', linkUrl: 'javascript:alert(1)', linkLabel: '' };
      const put = sinon.stub(element.$.announcement, 'put').resolves();
      await element._save();
      expect(put).to.have.been.calledOnce;
      expect(element.notify).to.have.been.calledWith({ message: 'announcementManagement.saved' });
    });

    test('lets the banner be turned off even after an over-long message was typed', async () => {
      element._exists = true;
      // what an administrator typing/pasting past the limit ends up with
      element.set('_entry.message', 'a'.repeat(ANNOUNCEMENT_MAX_LENGTH + 45));
      await flush();
      element.set('_entry.enabled', false);
      const put = sinon.stub(element.$.announcement, 'put').resolves();
      await element._save();
      expect(put).to.have.been.calledOnce;
      expect(element._messageInvalid).to.be.false;
      expect(element.$.announcement.data.properties.message).to.have.lengthOf(ANNOUNCEMENT_MAX_LENGTH);
    });

    test('does nothing while the announcement is still loading', async () => {
      element._loading = true;
      element._entry = { enabled: true, message: 'Maintenance', linkUrl: '', linkLabel: '' };
      const put = sinon.stub(element.$.announcement, 'put');
      const post = sinon.stub(element.$.announcement, 'post');
      await element._save();
      expect(put).to.not.have.been.called;
      expect(post).to.not.have.been.called;
    });
  });
});
