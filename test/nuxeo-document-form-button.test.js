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
import { fixture, html, login } from '@nuxeo/testing-helpers';
import '../elements/nuxeo-document-actions/nuxeo-document-form-button.js';

suite('nuxeo-document-form-button', () => {
  let server;
  let element;

  setup(async () => {
    server = await login();
    element = await fixture(html`<nuxeo-document-form-button></nuxeo-document-form-button>`);
    sinon.stub(element, 'i18n').callsFake((key) => key);
    sinon.stub(element, 'hasFacet').returns(false);
    sinon.stub(element, 'isTrashed').returns(false);
    sinon.stub(element, 'hasPermission').returns(false);
  });

  teardown(() => {
    server.restore();
  });

  suite('initial state', () => {
    test('should default layout to edit', () => {
      expect(element.layout).to.equal('edit');
    });

    test('should default icon to nuxeo:edit', () => {
      expect(element.icon).to.equal('nuxeo:edit');
    });

    test('should default showLabel to false', () => {
      expect(element.showLabel).to.be.false;
    });
  });

  suite('_isMutable', () => {
    test('should return true for normal document', () => {
      const doc = { uid: '1', type: 'File' };
      expect(element._isMutable(doc)).to.be.true;
    });

    test('should return false for Immutable document', () => {
      const doc = { uid: '1', type: 'File' };
      element.hasFacet.withArgs(doc, 'Immutable').returns(true);
      expect(element._isMutable(doc)).to.be.false;
    });

    test('should return false for Root type', () => {
      const doc = { uid: '1', type: 'Root' };
      expect(element._isMutable(doc)).to.be.false;
    });

    test('should return false for trashed document', () => {
      const doc = { uid: '1', type: 'File' };
      element.isTrashed.returns(true);
      expect(element._isMutable(doc)).to.be.false;
    });
  });

  suite('_isAvailable', () => {
    test('should return true when doc has WriteProperties and is mutable', () => {
      const doc = { uid: '1', type: 'File' };
      element.hasPermission.withArgs(doc, 'WriteProperties').returns(true);
      expect(element._isAvailable(doc)).to.be.true;
    });

    test('should return false when doc lacks WriteProperties', () => {
      const doc = { uid: '1', type: 'File' };
      expect(element._isAvailable(doc)).to.be.false;
    });

    test('should return false for Root type', () => {
      const doc = { uid: '1', type: 'Root' };
      element.hasPermission.withArgs(doc, 'WriteProperties').returns(true);
      expect(element._isAvailable(doc)).to.be.false;
    });

    test('should return false for null document', () => {
      expect(element._isAvailable(null)).to.not.be.ok;
    });
  });

  suite('editing a copy of the document', () => {
    let mockDialog;

    setup(() => {
      mockDialog = { opened: false, open: sinon.stub(), close: sinon.stub() };
      Object.defineProperty(element, 'dialog', {
        get: () => mockDialog,
        configurable: true,
      });
    });

    test('should hand the form a copy of the document when the dialog is opened', () => {
      element.document = { uid: '1', type: 'File', properties: { 'dc:title': 'title' } };
      element._openDialog();
      expect(element._editedDocument).to.deep.equal(element.document);
      expect(element._editedDocument).to.not.equal(element.document);
      expect(mockDialog.open).to.have.been.calledOnce;
    });

    test('should not mutate the input document when the form edits a multivalued property', () => {
      element.document = {
        uid: '1',
        type: 'File',
        properties: { 'ard:renditions': [{ renditiontyp: 'txt' }, { renditiontyp: 'pdf' }] },
      };
      element._openDialog();

      element._editedDocument.properties['ard:renditions'].splice(0, 1);

      expect(element.document.properties['ard:renditions']).to.have.lengthOf(2);
      expect(element.document.properties['ard:renditions'][0].renditiontyp).to.equal('txt');
    });

    test('should take a fresh copy every time the dialog is opened', () => {
      element.document = { uid: '1', type: 'File', properties: { 'dc:title': 'title' } };
      element._openDialog();
      element._editedDocument.properties['dc:title'] = 'discarded';

      element._openDialog();

      expect(element._editedDocument.properties['dc:title']).to.equal('title');
    });

    test('should handle an undefined document', () => {
      element._openDialog();
      expect(element._editedDocument).to.not.be.ok;
    });
  });

  suite('Escape key handling', () => {
    let closeDialogStub;
    let mockDialog;

    setup(() => {
      mockDialog = { opened: false, close: sinon.stub() };
      // Shadow the prototype getter on this instance so tests are fully isolated
      Object.defineProperty(element, 'dialog', {
        get: () => mockDialog,
        configurable: true,
      });
      closeDialogStub = sinon.stub(element, '_closeDialog');
    });

    test('closes dialog on Escape when dialog is open and event originates within the dialog', () => {
      mockDialog.opened = true;
      const event = { key: 'Escape', stopPropagation: sinon.stub(), composedPath: () => [mockDialog] };
      element._handleDialogKeydown(event);
      expect(closeDialogStub).to.have.been.calledOnce;
      expect(event.stopPropagation).to.have.been.calledOnce;
    });

    test('does not close dialog on Escape when event originates outside the dialog', () => {
      mockDialog.opened = true;
      const event = { key: 'Escape', stopPropagation: sinon.stub(), composedPath: () => [] };
      element._handleDialogKeydown(event);
      expect(closeDialogStub).not.to.have.been.called;
    });

    test('does not close dialog when a non-Escape key is pressed', () => {
      mockDialog.opened = true;
      const event = { key: 'Enter', stopPropagation: sinon.stub(), composedPath: () => [mockDialog] };
      element._handleDialogKeydown(event);
      expect(closeDialogStub).not.to.have.been.called;
    });

    test('does not close dialog when dialog is not open', () => {
      mockDialog.opened = false;
      const event = { key: 'Escape', stopPropagation: sinon.stub(), composedPath: () => [mockDialog] };
      element._handleDialogKeydown(event);
      expect(closeDialogStub).not.to.have.been.called;
    });
  });

  suite('lifecycle (WEBUI-2411)', () => {
    test('uses the legacy attached/detached hooks so the behaviors lifecycle runs', () => {
      const info = customElements.get('nuxeo-document-form-button').generatedFrom;
      expect(info.attached).to.be.a('function');
      expect(info.detached).to.be.a('function');
      // a connectedCallback/disconnectedCallback declared in the Polymer({}) object would replace Polymer's own
      expect(info.connectedCallback).to.be.undefined;
      expect(info.disconnectedCallback).to.be.undefined;
    });

    test('follows a locale change (I18nBehavior listener is registered on attach)', async () => {
      const original = window.nuxeo.I18n.translate;
      const translate = (key) => `LOCALE:${key}`;
      const fresh = await fixture(html`<nuxeo-document-form-button></nuxeo-document-form-button>`);
      try {
        window.nuxeo.I18n.translate = translate;
        document.dispatchEvent(new Event('i18n-locale-loaded'));
        expect(fresh.i18n).to.equal(translate);
      } finally {
        window.nuxeo.I18n.translate = original;
      }
    });

    test('removes its document keydown listener when detached', async () => {
      const fresh = await fixture(html`<nuxeo-document-form-button></nuxeo-document-form-button>`);
      const handler = fresh._boundDialogKeydown;
      expect(handler).to.be.a('function');
      const remove = sinon.spy(document, 'removeEventListener');
      try {
        fresh.parentNode.removeChild(fresh);
        expect(remove).to.have.been.calledWith('keydown', handler, true);
      } finally {
        remove.restore();
      }
    });
  });
});
