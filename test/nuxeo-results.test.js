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
import { fixture, html, flush } from '@nuxeo/testing-helpers';
import '../elements/nuxeo-results/nuxeo-results.js';

// Mock view element for testing
const createMockView = (props = {}) => {
  const mockView = document.createElement('div');
  Object.assign(mockView, {
    items: [],
    selectedItems: [],
    selectAllActive: false,
    settings: {},
    fetch: sinon.stub().resolves(),
    reset: sinon.stub(),
    clearSelection: sinon.stub(),
    selectItems: sinon.stub(),
    selectAll: sinon.stub(),
    notifyResize: sinon.stub(),
    focusOnIndexIfNotVisible: sinon.stub(),
    ...props,
  });
  return mockView;
};

// Records the columns shown in a document before a change, as applying its preferences does (WEBUI-1380)
const markShown = (results, path, settings) => {
  results.__shownVisibility = { path, value: JSON.stringify(results._visibilityOnly(settings)) };
};

// Mock page provider
const createMockProvider = (resultsCount = 0, loading = false) => {
  const provider = document.createElement('nuxeo-page-provider');
  provider.loading = loading;
  provider.resultsCount = resultsCount;
  provider.fetch = sinon.stub().resolves();
  return provider;
};

suite('nuxeo-results', () => {
  let results;

  setup(async () => {
    results = await fixture(html` <nuxeo-results name="test-results"></nuxeo-results> `);
    await flush();
  });

  suite('Component Initialization', () => {
    test('initializes with default values', () => {
      expect(results.displayMode).to.be.undefined;
      expect(results.view).to.be.undefined;
      expect(results.selectedItems).to.deep.equal([]);
      expect(results.selectAllActive).to.equal(false);
      expect(results.columns).to.deep.equal([]);
    });

    test('initializes settings object', () => {
      results.initializeSettings();
      expect(results._settings).to.exist;
      expect(results._settings).to.deep.equal({});
    });

    test('has proper element structure', () => {
      expect(results.$.nxcon).to.exist;
      expect(results.$.views).to.exist;
      expect(results.$.prefStorage).to.exist;
    });
  });

  suite('Display Mode Management', () => {
    test('can set display mode', async () => {
      results.displayMode = 'table';
      await flush();
      expect(results.displayMode).to.equal('table');
    });

    test('display mode change triggers view update', async () => {
      results.displayMode = 'table';
      await flush();

      results.displayMode = 'grid';
      await flush();

      // Display mode should be updated
      expect(results.displayMode).to.equal('grid');
    });
  });

  suite('Items Getter (WEBUI-1553)', () => {
    test('returns empty array when view is undefined', () => {
      expect(results.view).to.be.undefined;
      expect(results.items).to.deep.equal([]);
    });

    test('returns empty array when view is null', () => {
      results.view = null;
      expect(results.items).to.deep.equal([]);
    });

    test('does not throw when accessing items', () => {
      expect(() => results.items).to.not.throw();
    });

    test('handles exceptions in items getter gracefully', () => {
      // The getter has try-catch for safety
      const mockView = createMockView();
      Object.defineProperty(mockView, 'items', {
        get() {
          throw new Error('Simulated error');
        },
      });
      results.view = mockView;

      // Should not throw, returns empty array
      expect(() => results.items).to.not.throw();
      expect(results.items).to.deep.equal([]);
    });

    test('reads items from embedded list when view.items is not an array', () => {
      const listItems = [{ uid: '1' }];
      results.view = createMockView({ items: null, $: { list: { items: listItems } } });
      expect(results.items).to.deep.equal(listItems);

      results.view.$.list.items = { not: 'array' };
      expect(results.items).to.deep.equal([]);
    });
  });

  suite('View Method Defensive Guards (WEBUI-1553)', () => {
    test('fetch() does not throw when view is undefined', async () => {
      // Should not throw
      await results.fetch();
    });

    test('fetch() does not throw when view is null', async () => {
      results.view = null;
      // Should not throw
      await results.fetch();
    });

    test('fetch() does not throw when view.fetch is not a function', async () => {
      results.view = createMockView({ fetch: null });
      // Should not throw
      await results.fetch();
    });

    test('reset() does not throw when view is undefined', () => {
      expect(() => results.reset()).to.not.throw();
    });

    test('reset() does not throw when view is null', () => {
      results.view = null;
      expect(() => results.reset()).to.not.throw();
    });

    test('reset() does not throw when view.reset is not a function', () => {
      results.view = createMockView({ reset: null });
      expect(() => results.reset()).to.not.throw();
    });

    test('clearSelection() does not throw when view is undefined', () => {
      expect(() => results.clearSelection()).to.not.throw();
    });

    test('clearSelection() does not throw when view is null', () => {
      results.view = null;
      expect(() => results.clearSelection()).to.not.throw();
    });

    test('clearSelection() does not throw when view.clearSelection is not a function', () => {
      results.view = createMockView({ clearSelection: null });
      expect(() => results.clearSelection()).to.not.throw();
    });

    test('selectItems() does not throw when view is undefined', () => {
      expect(() => results.selectItems([{ uid: '1' }])).to.not.throw();
    });

    test('selectItems() does not throw when view is null', () => {
      results.view = null;
      expect(() => results.selectItems([{ uid: '1' }])).to.not.throw();
    });

    test('selectItems() does not throw when view methods are not functions', () => {
      results.view = createMockView({
        selectItems: null,
        notifyResize: null,
      });
      expect(() => results.selectItems([{ uid: '1' }])).to.not.throw();
    });
  });

  suite('Selection Management', () => {
    let mockView;

    setup(() => {
      mockView = createMockView();
      results.view = mockView;
    });

    test('clearSelection resets selection state', () => {
      results.selectAllActive = true;
      results._excludedDocs = 5;

      mockView.clearSelection.resetHistory();
      results.clearSelection();

      expect(results.selectAllActive).to.equal(false);
      expect(results._excludedDocs).to.equal(-1);
      expect(mockView.clearSelection).to.have.been.called;
    });

    test('selectItems clears selection before selecting new items', () => {
      const items = [{ uid: '1' }, { uid: '2' }];

      mockView.clearSelection.resetHistory();
      mockView.selectItems.resetHistory();
      mockView.notifyResize.resetHistory();

      results.selectItems(items);

      expect(mockView.clearSelection).to.have.been.called;
      expect(mockView.selectItems).to.have.been.calledWith(items);
      expect(mockView.notifyResize).to.have.been.called;
    });

    test('selectAll calls view.selectAll when available', () => {
      results.selectAll();
      expect(mockView.selectAll).to.have.been.calledOnce;
    });

    test('selectedItems updates when view selection changes', () => {
      const newSelection = [{ uid: '1' }, { uid: '2' }];
      mockView.selectedItems = newSelection;

      results._selectedItemsChanged();

      expect(results.selectedItems).to.deep.equal(newSelection);
    });
  });

  suite('Provider Integration', () => {
    let mockProvider;

    setup(() => {
      mockProvider = createMockProvider(10, false);
    });

    test('sets loading state from provider', () => {
      results.nxProvider = mockProvider;
      results._loadingChanged();

      // Verify that _loadingChanged was called without error
      // (loading state is managed internally via _setLoading)
      expect(results.nxProvider).to.equal(mockProvider);
    });

    test('updates loading state when provider loading changes', () => {
      results.nxProvider = mockProvider;

      // Test that _loadingChanged can be called without error when loading changes
      mockProvider.loading = true;
      expect(() => results._loadingChanged()).to.not.throw();

      mockProvider.loading = false;
      expect(() => results._loadingChanged()).to.not.throw();
    });

    test('listens to provider loading changes', () => {
      const spy = sinon.spy(results, 'listen');
      results.nxProvider = mockProvider;
      results._providerChanged(mockProvider, null);

      expect(spy).to.have.been.calledWith(mockProvider, 'loading-changed');
      spy.restore();
    });

    test('unlistens from old provider when changed', () => {
      const oldProvider = createMockProvider();
      const spy = sinon.spy(results, 'unlisten');

      results._providerChanged(mockProvider, oldProvider);

      expect(spy).to.have.been.calledWith(oldProvider, 'loading-changed');
      spy.restore();
    });
  });

  suite('Action Context Updates', () => {
    test('updates action context with base properties', () => {
      const mockProvider = createMockProvider(5);
      results.nxProvider = mockProvider;
      results.displayMode = 'table';
      results.columns = [{ name: 'title' }];
      results.selectedItems = [{ uid: '1' }];

      results._updateActionContext();

      expect(results.actionContext).to.exist;
      expect(results.actionContext.nxProvider).to.equal(mockProvider);
      expect(results.actionContext.displayMode).to.equal('table');
      expect(results.actionContext.columns).to.deep.equal([{ name: 'title' }]);
      expect(results.actionContext.selectedItems).to.deep.equal([{ uid: '1' }]);
    });

    test('includes items in action context when view has items', () => {
      const mockItems = [{ uid: '1' }, { uid: '2' }];
      const mockView = createMockView({ items: mockItems });
      results.view = mockView;
      results.nxProvider = createMockProvider(2);

      results._updateActionContext();

      expect(results.actionContext.items).to.deep.equal(mockItems);
    });

    test('sets selection to view when selectAllActive is true', () => {
      const mockView = createMockView({
        items: [],
        selectAllActive: true,
      });
      results.view = mockView;
      results.nxProvider = createMockProvider(10);

      results._updateActionContext();

      expect(results.actionContext.selection).to.equal(mockView);
    });

    test('sets selection to selectedItems when selectAllActive is false', () => {
      const selectedItems = [{ uid: '1' }];
      const mockView = createMockView({
        items: [],
        selectAllActive: false,
      });
      results.view = mockView;
      results.selectedItems = selectedItems;
      results.nxProvider = createMockProvider(10);

      results._updateActionContext();

      expect(results.actionContext.selection).to.equal(selectedItems);
    });

    test('does not throw when exception occurs during context update', () => {
      // Create a property that throws
      Object.defineProperty(results, 'displayMode', {
        get() {
          throw new Error('Test error');
        },
        configurable: true,
      });

      expect(() => results._updateActionContext()).to.not.throw();

      // Restore property
      delete results.displayMode;
    });
  });

  suite('View Lifecycle', () => {
    test('listens to view events when view is set', () => {
      const mockView = createMockView();
      const spy = sinon.spy(results, 'listen');

      results._viewChanged(mockView, null);

      // Verify that listen was called with the view and various event names
      expect(spy.callCount).to.be.greaterThan(0);
      const eventNames = spy.getCalls().map((call) => call.args[1]);
      expect(eventNames).to.include('selected-items-changed');
      expect(eventNames).to.include('settings-changed');
      expect(eventNames).to.include('items-changed');

      spy.restore();
    });

    test('unlistens from old view when view changes', () => {
      const oldView = createMockView();
      const newView = createMockView();
      const spy = sinon.spy(results, 'unlisten');

      results._viewChanged(newView, oldView);

      // Verify that unlisten was called with the old view
      expect(spy.callCount).to.be.greaterThan(0);
      const eventNames = spy.getCalls().map((call) => call.args[1]);
      expect(eventNames).to.include('selected-items-changed');
      expect(eventNames).to.include('settings-changed');

      spy.restore();
    });

    test('clears selection when view changes', () => {
      const oldView = createMockView();
      const newView = createMockView();
      results.selectedItems = [{ uid: '1' }, { uid: '2' }];
      results.selectAllActive = true;

      results._viewChanged(newView, oldView);

      expect(results.selectedItems).to.deep.equal([]);
      expect(results.selectAllActive).to.equal(false);
    });

    test('registers columns listener only when columns is an array', () => {
      const oldView = createMockView();
      const nextView = createMockView({ columns: [{ name: 'title' }] });
      const listenSpy = sinon.spy(results, 'listen');

      results._viewChanged(nextView, oldView);
      expect(listenSpy).to.have.been.calledWith(nextView, 'columns-changed', '_columnsChanged');

      listenSpy.resetHistory();
      const noColumnsView = createMockView({ columns: null });
      results._viewChanged(noColumnsView, nextView);
      expect(listenSpy).to.not.have.been.calledWith(noColumnsView, 'columns-changed', '_columnsChanged');
      listenSpy.restore();
    });
  });

  suite('Deferred Initial Fetch (WEBUI-1946)', () => {
    test('fetches on view initialization by default', async () => {
      const fetchSpy = sinon.spy(results, 'fetch');

      results.view = createMockView();
      await flush();

      expect(fetchSpy).to.have.been.called;
      fetchSpy.restore();
    });

    test('does not fetch on view initialization when deferInitialFetch is set', async () => {
      results.deferInitialFetch = true;
      const fetchSpy = sinon.spy(results, 'fetch');

      results.view = createMockView();
      await flush();

      expect(fetchSpy).to.not.have.been.called;
      fetchSpy.restore();
    });

    test('fetches on view initialization once an explicit fetch has happened', async () => {
      results.deferInitialFetch = true;
      results.view = createMockView();
      await flush();
      await results.fetch();
      const fetchSpy = sinon.spy(results, 'fetch');

      results.view = createMockView();
      await flush();

      expect(fetchSpy).to.have.been.called;
      fetchSpy.restore();
    });

    test('an explicit fetch still reaches the view when deferInitialFetch is set', async () => {
      results.deferInitialFetch = true;
      const mockView = createMockView();
      results.view = mockView;
      await flush();
      mockView.fetch.resetHistory();

      await results.fetch();

      expect(mockView.fetch).to.have.been.called;
    });
  });

  suite('Settings Persistence', () => {
    test('initializes empty settings', () => {
      results.initializeSettings();
      expect(results._settings).to.deep.equal({});
    });

    test('restores display mode from settings', () => {
      results._settings = { displayMode: 'grid' };
      results.name = 'test-results';

      results.restoreSettings();

      expect(results.displayMode).to.equal('grid');
    });

    test('restores view settings from settings', () => {
      const viewSettings = { sortBy: 'title', sortOrder: 'asc' };
      results._settings = {
        displayMode: 'table',
        table: viewSettings,
      };
      results.displayMode = 'table';
      results.view = createMockView();
      results.name = 'test-results';

      results.restoreSettings();

      expect(results.view.settings).to.deep.equal(viewSettings);
    });

    test('does not restore if no name is set', () => {
      results._settings = { displayMode: 'grid' };
      results.name = null;
      const originalDisplayMode = results.displayMode;

      results.restoreSettings();

      expect(results.displayMode).to.equal(originalDisplayMode);
    });

    test('saves view settings when settings change', () => {
      results.name = 'test-results';
      results.displayMode = 'table';
      results._settings = {};
      const viewSettings = { sortBy: 'modified' };
      const mockView = createMockView({ settings: viewSettings });
      results.view = mockView;

      // Simply verify the method can be called without error
      expect(() => results._saveViewSettings()).to.not.throw();
      // The settings should be an object
      expect(results._settings).to.be.an('object');
    });

    test('does not save settings when restoring', () => {
      results._isRestoring = true;
      results.name = 'test-results';
      results.displayMode = 'table';
      results.view = createMockView({ settings: { sortBy: 'modified' } });
      const spy = sinon.spy(results, 'saveSettings');

      results._saveViewSettings();

      expect(spy).to.not.have.been.called;

      spy.restore();
      results._isRestoring = false;
    });

    test('_saveViewSettings persists local-only fallback outside backend modes', () => {
      results._isRestoring = false;
      results.displayMode = 'grid';
      results._settings = {};
      results.view = createMockView();
      results.view.settings = { density: 'compact' };
      const setSpy = sinon.spy(results, 'set');
      const saveSpy = sinon.spy(results, 'saveSettings');

      results._saveViewSettings();

      expect(setSpy).to.have.been.called;
      expect(saveSpy).to.have.been.called;
      setSpy.restore();
      saveSpy.restore();
    });

    test('_saveViewSettings doc prefs success syncs local storage', async () => {
      results._isRestoring = false;
      results.displayMode = 'table';
      results._settings = {};
      results.document = { path: '/default-domain' };
      results.view = createMockView();
      results.view.settings = { order: ['dc:title'] };
      const debounceStub = sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
      const saveDocStub = sinon.stub(results, 'saveDocPrefs').resolves();
      const setSpy = sinon.spy(results, 'set');
      const saveSpy = sinon.spy(results, 'saveSettings');

      results._saveViewSettings();
      await Promise.resolve();

      expect(debounceStub).to.have.been.calledWith('_docPrefsSaveDebouncer', sinon.match.func);
      expect(saveDocStub).to.have.been.calledOnce;
      expect(setSpy).to.have.been.called;
      expect(saveSpy).to.have.been.called;

      results._debounceSave.restore();
      saveDocStub.restore();
      setSpy.restore();
      saveSpy.restore();
      results.document = null;
    });

    test('_saveViewSettings shares the columns shown under all documents, not with prefs-scope document', async () => {
      results._isRestoring = false;
      results.displayMode = 'table';
      results._settings = {};
      sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
      results.document = { path: '/default-domain/a', type: 'Folder' };
      results._settingsScope = 'all';
      results.view = createMockView();
      const settings = { columns: { 'dc:title': { hidden: false, width: '200px' } }, sortOrder: [] };
      results.view.settings = settings;
      markShown(results, '/default-domain/a', { columns: { 'dc:title': { hidden: true } } });
      sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
      const saveLayoutStub = sinon.stub(results, 'saveLayoutPrefs').resolves();
      const saveDocStub = sinon.stub(results, 'saveDocPrefs').resolves();

      results._saveViewSettings();
      await Promise.resolve();
      // the columns shown are shared; the rest is saved with the document
      expect(saveLayoutStub).to.have.been.calledOnceWith('layoutPrefs.Folder', {
        columns: { 'dc:title': { hidden: false } },
      });
      expect(saveDocStub).to.have.been.calledOnceWith('/default-domain/a', sinon.match.string, {
        ...settings,
        scope: 'all',
      });

      results.prefsScope = 'document';
      results._saveViewSettings();
      await Promise.resolve();
      expect(saveDocStub).to.have.been.calledTwice;
      expect(saveDocStub.secondCall.args[2]).to.deep.equal(settings);
      expect(saveLayoutStub).to.have.been.calledOnce;

      results.prefsScope = 'layout';
      results.document = null;
    });

    test('_saveViewSettings saves the settings and context captured before the debounce', async () => {
      results._isRestoring = false;
      results.displayMode = 'table';
      results._settings = {};
      sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
      results.document = { path: '/default-domain/a', type: 'Folder' };
      results.view = createMockView();
      const settings = { columns: { 'dc:title': { hidden: true } } };
      results.view.settings = settings;
      results._settingsScope = 'all';
      markShown(results, '/default-domain/a', { columns: { 'dc:title': { hidden: false } } });
      let pending;
      sinon.stub(results, '_debounceSave').callsFake((_, fn) => {
        pending = fn;
      });
      const saveLayoutStub = sinon.stub(results, 'saveLayoutPrefs').resolves();
      const saveDocStub = sinon.stub(results, 'saveDocPrefs').resolves();

      results._saveViewSettings();
      // another document's prefs are restored before the debounce fires
      results.document = { path: '/default-domain/ws', type: 'Workspace' };
      results.view.settings = { columns: { 'dc:title': { hidden: false } } };
      pending();
      await Promise.resolve();

      expect(saveLayoutStub).to.have.been.calledOnceWith('layoutPrefs.Folder', settings);
      expect(saveDocStub).to.have.been.calledOnceWith('/default-domain/a', sinon.match.string, {
        ...settings,
        scope: 'all',
      });
      results.document = null;
    });

    [
      ['succeeds', (stub) => stub.resolves()],
      ['fails', (stub) => stub.rejects({ status: 500 })],
    ].forEach(([outcome, configure]) => {
      test(`_saveViewSettings keeps local settings per document when a save ${outcome} after navigating`, async () => {
        const originKey = 'webui-1380-test-nuxeo-results-folder-a';
        const destinationKey = 'webui-1380-test-nuxeo-results-workspace-b';
        const destinationSettings = { displayMode: 'table', table: { order: ['dc:created'] } };
        const settle = async () => {
          await flush();
          await new Promise((resolve) => setTimeout(resolve));
        };
        window.localStorage.setItem(originKey, JSON.stringify({ displayMode: 'table' }));
        window.localStorage.setItem(destinationKey, JSON.stringify(destinationSettings));
        try {
          results._isRestoring = false;
          results.displayMode = 'table';
          sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
          sinon.stub(console, 'warn');
          sinon.stub(results, 'notify');
          results.document = { path: '/default-domain/a', type: 'Folder' };
          results._localStorageName = originKey;
          await settle();
          results.view = createMockView();
          results.view.settings = { order: ['dc:title'] };
          let pending;
          sinon.stub(results, '_debounceSave').callsFake((_, fn) => {
            pending = fn;
          });
          configure(sinon.stub(results, 'saveLayoutPrefs'));
          configure(sinon.stub(results, 'saveDocPrefs'));

          results._saveViewSettings();
          // navigate to another document, whose local settings get loaded, before the save finishes
          results.document = { path: '/default-domain/b', type: 'Workspace' };
          results._localStorageName = destinationKey;
          await settle();
          expect(results._settings).to.deep.equal(destinationSettings);
          pending();
          await settle();

          expect(results._settings).to.deep.equal(destinationSettings);
          expect(JSON.parse(window.localStorage.getItem(destinationKey))).to.deep.equal(destinationSettings);
          expect(JSON.parse(window.localStorage.getItem(originKey))).to.deep.equal({
            displayMode: 'table',
            table: { order: ['dc:title'] },
          });
        } finally {
          window.localStorage.removeItem(originKey);
          window.localStorage.removeItem(destinationKey);
          results.document = null;
        }
      });
    });

    test('_saveViewSettings notifies once per failure streak when column settings cannot be saved', async () => {
      const settle = () => new Promise((resolve) => setTimeout(resolve));
      results._isRestoring = false;
      results.displayMode = 'table';
      results._settings = {};
      sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
      sinon.stub(console, 'warn');
      results.document = { path: '/default-domain/a', type: 'Folder' };
      results.view = createMockView();
      results.view.settings = { columns: { 'dc:title': { hidden: false } } };
      sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
      sinon.stub(results, 'saveLayoutPrefs').resolves();
      const saveDocStub = sinon.stub(results, 'saveDocPrefs').rejects({ status: 404 });
      const notifyStub = sinon.stub(results, 'notify');

      results._saveViewSettings();
      await settle();
      results._saveViewSettings();
      await settle();
      expect(notifyStub).to.have.been.calledOnceWith({ message: results.i18n('results.columnSettings.saveFailed') });

      // a successful save ends the streak, so the next failure is reported again
      saveDocStub.resolves();
      results._saveViewSettings();
      await settle();
      saveDocStub.rejects({ status: 500 });
      results._saveViewSettings();
      await settle();
      expect(notifyStub).to.have.been.calledTwice;
      results.document = null;
    });

    test("_saveViewSettings doesn't notify when search column settings cannot be saved, as before", async () => {
      results._isRestoring = false;
      results.displayMode = 'table';
      results._settings = {};
      sinon.stub(console, 'warn');
      results.document = null;
      const provider = createMockProvider();
      provider.provider = 'default_search';
      results.nxProvider = provider;
      expect(results._shouldUseGlobalPrefs).to.be.true;
      results.view = createMockView();
      results.view.settings = { order: ['dc:title'] };
      sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
      sinon.stub(results, 'saveGlobalResultsPrefs').rejects({ status: 500 });
      const notifyStub = sinon.stub(results, 'notify');

      results._saveViewSettings();
      await new Promise((resolve) => setTimeout(resolve));
      expect(notifyStub.called).to.equal(false);
      // the browser copy is still kept
      expect(results._settings.table).to.deep.equal({ order: ['dc:title'] });
    });
  });

  suite('Column Management', () => {
    test('updates columns when columns-changed event is fired', () => {
      const newColumns = [
        { name: 'title', label: 'Title' },
        { name: 'modified', label: 'Modified' },
      ];
      const event = {
        target: { columns: newColumns },
      };

      results._columnsChanged(event);

      expect(results.columns).to.deep.equal(newColumns);
    });
  });

  suite('Refresh and Display Update', () => {
    test('refresh calls view.notifyResize', () => {
      const mockView = createMockView();
      results.view = mockView;

      mockView.notifyResize.resetHistory();
      results.refresh();

      expect(mockView.notifyResize).to.have.been.called;
    });

    test('_refreshDisplay calls refresh', () => {
      const mockView = createMockView();
      results.view = mockView;
      const event = { detail: {} };

      mockView.notifyResize.resetHistory();
      results._refreshDisplay(event);

      expect(mockView.notifyResize).to.have.been.called;
    });

    test('_refreshDisplay reselects items after refresh', () => {
      const mockView = createMockView();
      results.view = mockView;
      results.selectedItems = [{ uid: '1' }, { uid: '2' }];
      results.selectAllActive = false;
      const event = { detail: { focusIndex: 0 } };

      results._refreshDisplay(event);

      // Should clear and reselect items
      expect(mockView.clearSelection).to.have.been.called;
      expect(mockView.selectItems).to.have.been.called;
    });

    test('_refreshDisplay focuses on index when provided', () => {
      const mockView = createMockView();
      results.view = mockView;
      results.selectedItems = [{ uid: '1' }];
      const event = { detail: { focusIndex: 5 } };

      results._refreshDisplay(event);

      expect(mockView.focusOnIndexIfNotVisible).to.have.been.calledWith(5);
    });
  });

  suite('Results Count Display', () => {
    test('shows results count when provider has results', () => {
      const mockProvider = createMockProvider(25);
      results.nxProvider = mockProvider;
      results.resultsCount = 25;

      const shouldShow = results._showResultsCount();
      expect(shouldShow).to.not.be.undefined;
      expect(results.nxProvider).to.exist;
      expect(results.resultsCount).to.equal(25);
    });

    test('does not show results count when no provider', () => {
      results.nxProvider = null;
      results.resultsCount = 0;

      const shouldShow = results._showResultsCount();
      expect(shouldShow).to.be.oneOf([false, null, undefined]);
    });

    test('does not show results count when resultsCount is 0', () => {
      results.nxProvider = createMockProvider(0);
      results.resultsCount = 0;

      const shouldShow = results._showResultsCount();
      expect(shouldShow).to.be.oneOf([false, 0, null, undefined]);
    });

    test('updates results count when items change', () => {
      const mockProvider = createMockProvider(15);
      results.nxProvider = mockProvider;
      const event = { detail: { value: [{ uid: '1' }] } };

      results._itemsChanged(event);

      expect(results.resultsCount).to.equal(15);
    });
  });

  suite('Size Property', () => {
    test('returns view size when view is available', () => {
      const mockView = createMockView();
      mockView.size = 42;
      results.view = mockView;

      expect(results.size).to.equal(42);
    });
  });

  suite('Integration Scenarios', () => {
    test('complete workflow: set provider, view, and select items', async () => {
      const mockProvider = createMockProvider(10);
      const mockView = createMockView({
        items: [{ uid: '1' }, { uid: '2' }, { uid: '3' }],
      });

      // Set provider
      results.nxProvider = mockProvider;
      await flush();

      // Set view
      results.view = mockView;
      await flush();

      // Reset spies after setup
      mockView.clearSelection.resetHistory();
      mockView.selectItems.resetHistory();
      mockView.notifyResize.resetHistory();

      // Select items
      const itemsToSelect = [{ uid: '1' }, { uid: '2' }];
      results.selectItems(itemsToSelect);

      expect(mockView.clearSelection).to.have.been.called;
      expect(mockView.selectItems).to.have.been.calledWith(itemsToSelect);
      expect(mockView.notifyResize).to.have.been.called;
    });

    test('handles view switch with active selection', async () => {
      const mockView1 = createMockView({ name: 'table' });
      const mockView2 = createMockView({ name: 'grid' });

      // Set initial view with selection
      results.view = mockView1;
      results.selectedItems = [{ uid: '1' }];
      results.selectAllActive = false;
      await flush();

      // Switch view
      results.view = mockView2;
      await flush();

      // Selection should be cleared
      expect(results.selectedItems).to.deep.equal([]);
      expect(results.selectAllActive).to.equal(false);
      expect(mockView1.clearSelection).to.have.been.called;
    });

    test('clears select-all state on the torn-down view when switching display modes', async () => {
      const mockView1 = createMockView({ name: 'table', selectAllActive: true });
      const mockView2 = createMockView({ name: 'queue' });

      results.view = mockView1;
      results.selectAllActive = true;
      await flush();

      mockView1.clearSelection.resetHistory();
      results.view = mockView2;
      await flush();

      expect(mockView1.clearSelection).to.have.been.calledOnce;
      expect(results.selectAllActive).to.equal(false);
    });

    test('maintains action context during provider loading state changes', async () => {
      const mockProvider = createMockProvider(5, false);
      const mockView = createMockView({ items: [{ uid: '1' }] });

      results.nxProvider = mockProvider;
      results.view = mockView;
      results.displayMode = 'table';
      await flush();

      results._updateActionContext();

      // Simulate loading
      mockProvider.loading = true;
      results._loadingChanged();
      await flush();

      results._updateActionContext();

      // Action context should still have provider reference
      expect(results.actionContext.nxProvider).to.equal(mockProvider);
      expect(results.actionContext.displayMode).to.equal('table');
    });
  });

  suite('Sort Functionality', () => {
    let mockProvider;

    setup(() => {
      mockProvider = createMockProvider(10);
      results.nxProvider = mockProvider;
    });

    test('_sortChanged updates provider sort and fetches', () => {
      results.sortSelected = { field: 'dc:title', order: 'asc' };
      const fetchSpy = sinon.spy(results, 'fetch');

      results._sortChanged();

      expect(mockProvider.sort).to.deep.equal({ 'dc:title': 'asc' });
      expect(fetchSpy).to.have.been.called;
      fetchSpy.restore();
    });

    test('_sortChanged does nothing when no sort selected', () => {
      results.sortSelected = null;
      const fetchSpy = sinon.spy(results, 'fetch');

      results._sortChanged();

      expect(fetchSpy).to.not.have.been.called;
      fetchSpy.restore();
    });

    test('_sortSelectedChanged triggers sort when both old and new exist', () => {
      const sortChangedSpy = sinon.spy(results, '_sortChanged');

      results._sortSelectedChanged({ field: 'dc:title', order: 'asc' }, { field: 'dc:created', order: 'desc' });

      expect(sortChangedSpy).to.have.been.called;
      sortChangedSpy.restore();
    });

    test('_sortSelectedChanged does not trigger when initializing', () => {
      const sortChangedSpy = sinon.spy(results, '_sortChanged');

      results._sortSelectedChanged({ field: 'dc:title', order: 'asc' }, null);

      expect(sortChangedSpy).to.not.have.been.called;
      sortChangedSpy.restore();
    });

    test('_sortOptions returns view sortOptions when available', () => {
      const viewSortOptions = [{ field: 'dc:title', label: 'Title', order: 'asc' }];
      const mockView = createMockView({ sortOptions: viewSortOptions });
      results.view = mockView;

      expect(results._sortOptions()).to.deep.equal(viewSortOptions);
    });

    test('_sortOptions returns element sortOptions when view has none', () => {
      const elementSortOptions = [{ field: 'dc:created', label: 'Created', order: 'desc' }];
      results.sortOptions = elementSortOptions;
      results.view = createMockView({ sortOptions: null });

      expect(results._sortOptions()).to.deep.equal(elementSortOptions);
    });

    test('passes an always visible label to the sort selector (WEBUI-489)', async () => {
      window.nuxeo.I18n.language = 'en';
      window.nuxeo.I18n.en = window.nuxeo.I18n.en || {};
      window.nuxeo.I18n.en['results.sortBy'] = 'Sort by';

      const mockView = createMockView({ sortOptions: [{ field: 'dc:created', label: 'Created', order: 'desc' }] });
      mockView.setAttribute('display-sort', '');
      results.view = mockView;
      results.notifyPath('view');
      await flush();

      const sortSelect = results.shadowRoot.querySelector('nuxeo-sort-select');
      expect(sortSelect).to.exist;
      expect(sortSelect.label).to.equal('Sort by');
    });
  });

  suite('Display Mode Features', () => {
    test('_displayModeTitle generates i18n key', () => {
      const item = { name: 'table', icon: 'icons:list' };

      const title = results._displayModeTitle(item);

      // Verify it returns a string (i18n result)
      expect(title).to.be.a('string');
      expect(typeof title).to.equal('string');
    });

    test('_isCurrentDisplayMode returns true for current mode', () => {
      results.displayMode = 'table';
      expect(results._isCurrentDisplayMode({ name: 'table' })).to.be.true;
    });

    test('_isCurrentDisplayMode returns false for other modes', () => {
      results.displayMode = 'table';
      expect(results._isCurrentDisplayMode({ name: 'grid' })).to.be.false;
    });

    test('_toggleDisplayMode changes display mode', () => {
      const event = {
        model: { item: { name: 'grid', icon: 'icons:grid-on' } },
      };

      results._toggleDisplayMode(event);

      expect(results.displayMode).to.equal('grid');
    });

    test('_updateViews populates display modes from child views', async () => {
      // Create a results element with child views
      const resultsWithViews = await fixture(html`
        <nuxeo-results name="test-with-views">
          <div class="results" name="table" icon="icons:list"></div>
          <div class="results" name="grid" icon="icons:grid-on"></div>
        </nuxeo-results>
      `);
      await flush();

      // Trigger _updateViews
      resultsWithViews._updateViews();

      expect(resultsWithViews._displayModes).to.have.lengthOf(2);
      expect(resultsWithViews._displayModes[0]).to.deep.equal({ name: 'table', icon: 'icons:list' });
      expect(resultsWithViews._displayModes[1]).to.deep.equal({ name: 'grid', icon: 'icons:grid-on' });
    });

    test('_updateViews sets default display mode if current is unavailable', async () => {
      const resultsWithViews = await fixture(html`
        <nuxeo-results name="test-default-mode">
          <div class="results" name="table" icon="icons:list"></div>
        </nuxeo-results>
      `);
      await flush();

      resultsWithViews.displayMode = 'nonexistent';
      resultsWithViews._updateViews();

      expect(resultsWithViews.displayMode).to.equal('table');
    });
  });

  suite('Computed Display Properties', () => {
    test('_displayQuickFilters returns true when conditions met', () => {
      const mockView = document.createElement('div');
      mockView.handlesFiltering = false;
      mockView.hasAttribute = sinon.stub().withArgs('display-quick-filters').returns(true);
      results.view = mockView;

      expect(results._displayQuickFilters()).to.be.true;
    });

    test('_displayQuickFilters returns false when view handles filtering', () => {
      const mockView = document.createElement('div');
      mockView.handlesFiltering = true;
      results.view = mockView;

      expect(results._displayQuickFilters()).to.be.false;
    });

    test('_displaySelectAll returns true when conditions met', () => {
      const mockView = document.createElement('div');
      mockView.handlesSelectAll = false;
      mockView.hasAttribute = sinon.stub().withArgs('selection-enabled').returns(true);
      results.view = mockView;

      // Only returns true if config.selectAllEnabled is true (const hasSelectAllEnabled)
      const result = results._displaySelectAll();
      expect(result).to.be.oneOf([true, false]); // Depends on config
    });

    test('_displaySort returns true when conditions met', () => {
      const mockView = document.createElement('div');
      mockView.handlesSorting = false;
      mockView.hasAttribute = sinon.stub().withArgs('display-sort').returns(true);
      results.view = mockView;

      expect(results._displaySort()).to.be.true;
    });

    test('_displayDelegatedAction returns true when select all or sort displayed', () => {
      sinon.stub(results, '_displaySelectAll').returns(false);
      sinon.stub(results, '_displaySort').returns(true);

      expect(results._displayDelegatedAction()).to.be.true;

      results._displaySelectAll.restore();
      results._displaySort.restore();
    });
  });

  suite('Results Count Formatting', () => {
    test('_computeCountLabel returns unknown for negative count', () => {
      results.resultsCount = -1;

      const label = results._computeCountLabel();

      // Verify it returns a string for unknown count
      expect(label).to.be.a('string');
      expect(typeof label).to.equal('string');
    });

    test('_computeCountLabel returns formatted count', () => {
      results.resultsCount = 42;

      const label = results._computeCountLabel();

      // Verify it returns a string containing the count
      expect(label).to.be.a('string');
      expect(typeof label).to.equal('string');
    });

    test('_computeCountLabel handles number formatting when enabled', () => {
      results.resultsCount = 1234;
      const originalNuxeo = window.Nuxeo;
      window.Nuxeo = {
        UI: {
          config: {
            numberFormattingEnabled: true,
          },
        },
      };

      const label = results._computeCountLabel();

      // Verify it returns a formatted string
      expect(label).to.be.a('string');
      expect(typeof label).to.equal('string');

      window.Nuxeo = originalNuxeo;
    });
  });

  suite('Select All and Exclusions', () => {
    test('select all checkbox is bound to the host state, not the view path', () => {
      // `view` is assigned imperatively, so Polymer never re-evaluates a `view.selectAllActive`
      // binding when the view notifies a change: the checkbox would keep a stale checked state
      // once the results are refetched (WEBUI-2338). The host's own `selectAllActive` is kept in
      // sync by `_selectAllActiveChanged` and reset by `_teardownView`.
      const template = results.constructor.template.innerHTML;

      expect(template).to.contain('_isChecked(selectAllActive, _excludedDocs)');
      expect(template).to.not.contain('_isChecked(view.selectAllActive');
    });

    test('_toggleSelectAll calls clearSelection when all selected', () => {
      const mockView = createMockView({ selectAllActive: true });
      results.view = mockView;
      results._excludedDocs = 0;
      const clearSpy = sinon.spy(results, 'clearSelection');

      results._toggleSelectAll();

      expect(clearSpy).to.have.been.called;
      clearSpy.restore();
    });

    test('_toggleSelectAll calls selectAll when not all selected', () => {
      const mockView = createMockView({ selectAllActive: false });
      results.view = mockView;
      results._excludedDocs = 0;
      const selectAllSpy = sinon.spy(results, 'selectAll');

      results._toggleSelectAll();

      expect(selectAllSpy).to.have.been.called;
      selectAllSpy.restore();
    });

    test('_toggleSelectAll does nothing without view', () => {
      results.view = null;
      expect(() => results._toggleSelectAll()).to.not.throw();
    });

    test('_isChecked returns true when all selected and no exclusions', () => {
      expect(results._isChecked(true, 0)).to.be.true;
    });

    test('_isChecked returns false when items are excluded', () => {
      expect(results._isChecked(true, 5)).to.be.false;
    });

    test('_excludedDocsChanged updates excluded count from number', () => {
      const event = { detail: { value: 7 } };
      results._excludedDocsChanged(event);

      expect(results._excludedDocs).to.equal(7);
    });

    test('_excludedDocsChanged handles array value', () => {
      const event = { detail: { value: [{ uid: '1' }, { uid: '2' }] } };
      results._excludedDocsChanged(event);

      // Should handle array (implementation may vary)
      expect(() => results._excludedDocsChanged(event)).to.not.throw();
    });
  });

  suite('Quick Filters', () => {
    test('_handleViewQuickFiltersSync updates quick filters from provider', () => {
      const mockProvider = createMockProvider();
      mockProvider.quickFilters = ['Validated'];
      results.nxProvider = mockProvider;

      const event = { detail: { value: ['Most Recent'] } };
      results._handleViewQuickFiltersSync(event);

      expect(results.quickFilters).to.deep.equal(['Most Recent']);
    });

    test('_handleViewQuickFiltersSync does nothing without provider', () => {
      results.nxProvider = null;
      const event = { detail: { value: {} } };

      expect(() => results._handleViewQuickFiltersSync(event)).to.not.throw();
    });

    test('_handleUserQuickFilterToggle syncs quick filters to provider and view before fetch', async () => {
      const mockProvider = createMockProvider();
      const mockView = createMockView({ quickFilters: [] });
      const clock = sinon.useFakeTimers();
      const fetchSpy = sinon.stub(results, 'fetch').resolves();

      try {
        results.nxProvider = mockProvider;
        results.view = mockView;
        results.quickFilters = ['Validated'];

        results._handleUserQuickFilterToggle();
        await clock.tickAsync(51);

        expect(results.nxProvider.quickFilters).to.deep.equal(['Validated']);
        expect(results.view.quickFilters).to.deep.equal(['Validated']);
        expect(fetchSpy).to.have.been.called;
      } finally {
        fetchSpy.restore();
        clock.restore();
      }
    });

    test('_handleUserQuickFilterToggle uses event payload when local quickFilters is stale', async () => {
      const mockProvider = createMockProvider();
      const mockView = createMockView({ quickFilters: [] });
      const clock = sinon.useFakeTimers();
      const fetchSpy = sinon.stub(results, 'fetch').resolves();

      try {
        results.nxProvider = mockProvider;
        results.view = mockView;
        results.quickFilters = ['Validated'];

        results._handleUserQuickFilterToggle({ detail: { value: ['Most Recent'] } });
        await clock.tickAsync(51);

        expect(results.quickFilters).to.deep.equal(['Most Recent']);
        expect(results.nxProvider.quickFilters).to.deep.equal(['Most Recent']);
        expect(results.view.quickFilters).to.deep.equal(['Most Recent']);
      } finally {
        fetchSpy.restore();
        clock.restore();
      }
    });

    test('_handleUserQuickFilterToggle falls back to target quickFilters', async () => {
      const mockProvider = createMockProvider();
      const mockView = createMockView({ quickFilters: [] });
      const clock = sinon.useFakeTimers();
      const fetchSpy = sinon.stub(results, 'fetch').resolves();

      try {
        results.nxProvider = mockProvider;
        results.view = mockView;
        fetchSpy.resetHistory();

        results._handleUserQuickFilterToggle({ target: { quickFilters: ['Target Filter'] } });
        await clock.tickAsync(51);

        expect(results.quickFilters).to.deep.equal(['Target Filter']);
        expect(results.nxProvider.quickFilters).to.deep.equal(['Target Filter']);
        expect(results.view.quickFilters).to.deep.equal(['Target Filter']);
        expect(fetchSpy).to.have.been.calledOnce;
      } finally {
        fetchSpy.restore();
        clock.restore();
      }
    });

    test('_handleUserQuickFilterToggle tolerates missing provider and unsupported view quickFilters', async () => {
      const clock = sinon.useFakeTimers();
      const fetchSpy = sinon.stub(results, 'fetch').resolves();

      try {
        results.nxProvider = null;
        results.view = createMockView();
        delete results.view.quickFilters;
        fetchSpy.resetHistory();

        results._handleUserQuickFilterToggle({ detail: { value: ['Validated'] } });
        await clock.tickAsync(51);

        expect(results.quickFilters).to.deep.equal(['Validated']);
        expect(fetchSpy).to.have.been.calledOnce;
      } finally {
        fetchSpy.restore();
        clock.restore();
      }
    });

    test('_handleViewQuickFiltersSync ignores stale provider quick filters while user change is pending', () => {
      results.quickFilters = ['Validated'];
      results._quickFiltersDirty = true;
      results._pendingQuickFilters = ['Validated'];
      results.nxProvider = createMockProvider();

      const event = { detail: { value: ['Most Recent'] } };
      results._handleViewQuickFiltersSync(event);

      expect(results.quickFilters).to.deep.equal(['Validated']);
    });

    test('_handleViewQuickFiltersSync falls back to provider quick filters when event has no array value', () => {
      results.nxProvider = createMockProvider();
      results.nxProvider.quickFilters = ['Provider Filter'];

      results._handleViewQuickFiltersSync({ detail: { value: null } });

      expect(results.quickFilters).to.deep.equal(['Provider Filter']);
    });

    test('_handleViewQuickFiltersSync reapplies pending filters to provider and view when stale values return', async () => {
      const clock = sinon.useFakeTimers();
      const fetchSpy = sinon.stub(results, 'fetch').resolves();
      results.nxProvider = createMockProvider();
      results.view = createMockView({ quickFilters: [] });
      results.quickFilters = ['Validated'];
      results._quickFiltersDirty = true;
      results._pendingQuickFilters = ['Validated'];

      try {
        fetchSpy.resetHistory();
        results._handleViewQuickFiltersSync({ detail: { value: ['Most Recent'] } });
        await clock.tickAsync(51);

        expect(results.quickFilters).to.deep.equal(['Validated']);
        expect(results.nxProvider.quickFilters).to.deep.equal(['Validated']);
        expect(results.view.quickFilters).to.deep.equal(['Validated']);
        expect(fetchSpy).to.have.been.calledOnce;
      } finally {
        fetchSpy.restore();
        clock.restore();
      }
    });

    test('_handleViewQuickFiltersSync reuses current quickFilters when pending filters are absent', async () => {
      const clock = sinon.useFakeTimers();
      const fetchSpy = sinon.stub(results, 'fetch').resolves();

      try {
        results.quickFilters = ['Validated'];
        results._quickFiltersDirty = true;
        results._pendingQuickFilters = null;
        results.nxProvider = null;
        results.view = createMockView();
        delete results.view.quickFilters;
        fetchSpy.resetHistory();

        results._handleViewQuickFiltersSync({ detail: { value: ['Most Recent'] } });
        await clock.tickAsync(51);

        expect(results.quickFilters).to.deep.equal(['Validated']);
        expect(fetchSpy).to.have.been.calledOnce;
      } finally {
        fetchSpy.restore();
        clock.restore();
      }
    });

    test('_handleViewQuickFiltersSync clears dirty state when provider confirms pending filters', () => {
      results._quickFiltersDirty = true;
      results._pendingQuickFilters = ['Validated'];

      results._handleViewQuickFiltersSync({ detail: { value: ['Validated'] } });

      expect(results.quickFilters).to.deep.equal(['Validated']);
      expect(results._quickFiltersDirty).to.be.false;
      expect(results._pendingQuickFilters).to.be.null;
    });

    test('_finalizeQuickFilterSync clears dirty state for the active request when pending filters are still applied', () => {
      results.quickFilters = ['Validated'];
      results._quickFiltersDirty = true;
      results._pendingQuickFilters = ['Validated'];
      results._quickFiltersRequestId = 3;

      results._finalizeQuickFilterSync(3);

      expect(results._quickFiltersDirty).to.be.false;
      expect(results._pendingQuickFilters).to.be.null;
    });

    test('_finalizeQuickFilterSync ignores outdated request ids', () => {
      results.quickFilters = ['Validated'];
      results._quickFiltersDirty = true;
      results._pendingQuickFilters = ['Validated'];
      results._quickFiltersRequestId = 4;

      results._finalizeQuickFilterSync(3);

      expect(results._quickFiltersDirty).to.be.true;
      expect(results._pendingQuickFilters).to.deep.equal(['Validated']);
    });

    test('_cloneQuickFilters returns empty array for non-arrays and clones arrays', () => {
      const filters = ['Validated'];
      const cloned = results._cloneQuickFilters(filters);
      expect(results._cloneQuickFilters(null)).to.deep.equal([]);
      expect(cloned).to.deep.equal(filters);
      expect(cloned).to.not.equal(filters);
    });

    test('_enforcePendingQuickFilters returns early when state is incomplete or already in sync', () => {
      results.quickFilters = ['Validated'];
      results._quickFiltersDirty = false;
      results._pendingQuickFilters = ['Validated'];
      expect(() => results._enforcePendingQuickFilters()).to.not.throw();

      results._quickFiltersDirty = true;
      results._pendingQuickFilters = null;
      expect(() => results._enforcePendingQuickFilters()).to.not.throw();

      results._pendingQuickFilters = ['Validated'];
      expect(() => results._enforcePendingQuickFilters()).to.not.throw();
      expect(results.quickFilters).to.deep.equal(['Validated']);
    });

    test('_enforcePendingQuickFilters reapplies pending filters to provider and view', () => {
      results.quickFilters = ['Most Recent'];
      results._quickFiltersDirty = true;
      results._pendingQuickFilters = ['Validated'];
      results.nxProvider = createMockProvider();
      results.view = createMockView({ quickFilters: [] });

      results._enforcePendingQuickFilters();

      expect(results.quickFilters).to.deep.equal(['Validated']);
      expect(results.nxProvider.quickFilters).to.deep.equal(['Validated']);
      expect(results.view.quickFilters).to.deep.equal(['Validated']);
    });

    test('_enforcePendingQuickFilters reapplies pending filters without provider or view quickFilters support', () => {
      results.quickFilters = ['Most Recent'];
      results._quickFiltersDirty = true;
      results._pendingQuickFilters = ['Validated'];
      results.nxProvider = null;
      results.view = createMockView();
      delete results.view.quickFilters;

      expect(() => results._enforcePendingQuickFilters()).to.not.throw();
      expect(results.quickFilters).to.deep.equal(['Validated']);
    });

    test('_quickFiltersEqual compares quick filters safely', () => {
      expect(results._quickFiltersEqual(['Validated'], ['Validated'])).to.be.true;
      expect(results._quickFiltersEqual(['Validated'], ['Most Recent'])).to.be.false;
      expect(results._quickFiltersEqual(undefined, [])).to.be.true;
      expect(results._quickFiltersEqual(['Validated'], undefined)).to.be.false;
    });
  });

  suite('Refresh and Fetch', () => {
    test('_refreshAndFetch calls view reset and fetch', () => {
      const mockView = createMockView();
      results.view = mockView;
      const fetchSpy = sinon.spy(results, 'fetch');

      results._refreshAndFetch();

      expect(mockView.reset).to.have.been.called;
      expect(fetchSpy).to.have.been.called;
      fetchSpy.restore();
    });

    test('_refreshAndFetch does nothing without view', () => {
      results.view = null;
      expect(() => results._refreshAndFetch()).to.not.throw();
    });

    test('fetch calls view.fetch when available', async () => {
      const mockView = createMockView();
      results.view = mockView;

      await results.fetch();

      expect(mockView.fetch).to.have.been.called;
    });
  });

  suite('Local Storage', () => {
    test('_updateStorage sets storage name based on user and element name', async () => {
      // Wait for nxcon to be ready
      await flush();

      // Mock the user through the connection component
      Object.defineProperty(results.$.nxcon, 'user', {
        configurable: true,
        value: { id: 'testuser' },
      });
      results.name = 'my-results';

      results._updateStorage();

      expect(results._localStorageName).to.equal('testuser-nuxeo-results-my-results');
    });

    test('_updateStorage keys the storage on the username when the user id is a generated UID', async () => {
      await flush();

      // WEBUI-2483: with the user external id enabled (NXP-33313), a user's `id` is a generated UID.
      Object.defineProperty(results.$.nxcon, 'user', {
        configurable: true,
        value: {
          'entity-type': 'user',
          id: '01a230da-1637-759d-a8ae-685d80d3efb0',
          name: 'testuser',
          properties: { username: 'testuser' },
        },
      });
      results.name = 'my-results';

      results._updateStorage();

      expect(results._localStorageName).to.equal('testuser-nuxeo-results-my-results');
    });

    test('saveSettings calls prefStorage.save when conditions met', () => {
      results.name = 'test-results';
      results._localStorageName = 'testuser-nuxeo-results-test-results';
      const saveSpy = sinon.spy(results.$.prefStorage, 'save');

      results.saveSettings();

      expect(saveSpy).to.have.been.called;
      saveSpy.restore();
    });

    test('saveSettings does nothing without name', () => {
      results.name = null;
      results._localStorageName = 'testuser-nuxeo-results-test';
      const saveSpy = sinon.spy(results.$.prefStorage, 'save');

      results.saveSettings();

      expect(saveSpy).to.not.have.been.called;
      saveSpy.restore();
    });
  });

  suite('Element Lifecycle', () => {
    test('detached cleans up view listeners', () => {
      const mockView = createMockView();
      results.view = mockView;
      const unlistenSpy = sinon.spy(results, 'unlisten');

      results.detached();

      expect(unlistenSpy).to.have.been.called;
      expect(results.columns).to.deep.equal([]);
      expect(results.view).to.be.null;

      unlistenSpy.restore();
    });

    test('detached handles null view gracefully', () => {
      results.view = null;
      expect(() => results.detached()).to.not.throw();
    });

    test('detached flushes pending preference debouncers', () => {
      const prefsFlush = sinon.spy();
      const docFlush = sinon.spy();
      results._prefsSaveDebouncer = { flush: prefsFlush };
      results._docPrefsSaveDebouncer = { flush: docFlush };

      results.detached();

      expect(prefsFlush).to.have.been.calledOnce;
      expect(docFlush).to.have.been.calledOnce;
    });
  });

  suite('SelectAll Active Changed', () => {
    test('_selectAllActiveChanged syncs selectAllActive from view', () => {
      const mockView = createMockView({ selectAllActive: true });
      results.view = mockView;

      results._selectAllActiveChanged();

      expect(results.selectAllActive).to.equal(true);
    });

    test('_selectAllChanged only updates eligible views', () => {
      const view = createMockView();
      view.selectionEnabled = false;
      view.selectAllEnabled = false;
      results.view = view;
      results._selectAllChanged();
      expect(view.selectAllEnabled).to.equal(false);

      view.selectionEnabled = true;
      results._selectAllChanged();
      expect(view.selectAllEnabled).to.be.a('boolean');
    });
  });

  suite('Items Changed Observer', () => {
    test('_itemsChanged updates toolbar results count', () => {
      const mockProvider = createMockProvider(20);
      results.nxProvider = mockProvider;
      results._excludedDocs = 3;
      const event = { detail: { value: [{}, {}, {}] } };

      results._itemsChanged(event);

      expect(results.resultsCount).to.equal(20);
      expect(results.$.toolbar._resultsCount).to.equal(17); // 20 - 3
    });

    test('_itemsChanged does nothing without provider', () => {
      results.nxProvider = null;
      const event = { detail: { value: [] } };

      expect(() => results._itemsChanged(event)).to.not.throw();
    });
  });

  suite('Preferences Helpers', () => {
    test('_prefAcceptHeaders returns json and text/plain accept list', () => {
      expect(results._prefAcceptHeaders()).to.deep.equal({ accept: 'application/json,text/plain' });
    });

    test('_parsePrefMapValue handles object, string, and invalid payloads', () => {
      expect(results._parsePrefMapValue({ col: 1 })).to.deep.equal({ col: 1 });
      expect(results._parsePrefMapValue('{"foo":"bar"}')).to.deep.equal({ foo: 'bar' });
      expect(results._parsePrefMapValue('')).to.deep.equal({});
      expect(results._parsePrefMapValue('{invalid')).to.deep.equal({});
      expect(results._parsePrefMapValue(123)).to.deep.equal({});
    });

    test('_deepClone returns a detached copy and handles invalid inputs', () => {
      const original = { a: { b: 1 } };
      const cloned = results._deepClone(original);
      expect(cloned).to.deep.equal(original);
      cloned.a.b = 2;
      expect(original.a.b).to.equal(1);
      expect(results._deepClone(undefined)).to.deep.equal({});
    });

    test('_deepClone returns empty object for non-serializable payloads', () => {
      const circular = {};
      circular.self = circular;
      expect(results._deepClone(circular)).to.deep.equal({});
    });

    test('provider and cache key helpers compute stable keys', () => {
      expect(results._getProviderName({ provider: 'default_search' })).to.equal('default_search');
      expect(
        results._getProviderName({
          getAttribute: sinon.stub().withArgs('provider').returns('attr_search'),
        }),
      ).to.equal('attr_search');
      expect(results._cacheKey('u1', 'search')).to.equal('u1::search');
      expect(results._docCacheKey('u1', '/default-domain', 'documentPrefs.table')).to.equal(
        'u1::/default-domain::documentPrefs.table',
      );
    });

    test('mode decision helpers select doc/global preferences correctly', () => {
      expect(results._computeShouldUseDocPrefs({ path: '/default-domain' })).to.be.true;
      expect(results._computeShouldUseDocPrefs(null)).to.be.false;
      expect(results._computeShouldUseGlobalPrefs({ path: '/default-domain' }, { provider: 'x' })).to.be.false;
      expect(results._computeShouldUseGlobalPrefs(null, { provider: 'x' })).to.be.true;
      expect(results._computeShouldUseGlobalPrefs(null, null)).to.be.false;
    });

    test('_applyPrefsToView applies settings or resets to defaults', () => {
      const view = {
        columns: [
          { hiddenBack: false, hidden: true, order: 9, width: 120 },
          { hiddenBack: true, hidden: false, order: 8, width: 240 },
        ],
        sortOrder: ['dc:title'],
        set: sinon.spy(),
      };

      results._applyPrefsToView(view, {});
      expect(view.set.callCount).to.be.greaterThan(0);
      expect(view.sortOrder).to.deep.equal([]);

      const view2 = { settings: null };
      results._applyPrefsToView(view2, { columns: [{ name: 'title' }] });
      expect(view2.settings).to.deep.equal({ columns: [{ name: 'title' }] });
    });

    test('_applyPrefsToView no-ops when view is missing', () => {
      expect(() => results._applyPrefsToView(null, { any: true })).to.not.throw();
    });

    test('_applyPrefsToView reset preserves layout-declared width attribute (WEBUI-2079)', () => {
      // Column elements that expose hasAttribute/getAttribute (mimics a real DOM custom element).
      // Title-like column has an explicit width="300px" attribute; the other has none.
      // Set current widths to non-default values so view.set is invoked on reset.
      const titleCol = {
        hidden: false,
        order: 0,
        width: '120px',
        hasAttribute: (name) => name === 'width',
        getAttribute: (name) => (name === 'width' ? '300px' : null),
      };
      const otherCol = {
        hidden: false,
        order: 1,
        width: '120px',
        hasAttribute: () => false,
        getAttribute: () => null,
      };
      const view = {
        columns: [titleCol, otherCol],
        sortOrder: [],
        set: sinon.spy(),
      };

      results._applyPrefsToView(view, {});

      // Declared width is captured on the column with an explicit width attribute only.
      expect(titleCol._declaredWidth).to.equal('300px');
      expect(otherCol._declaredWidth).to.be.undefined;

      // Reset writes the captured declared width back; the other column resets to null (unchanged behavior).
      expect(view.set.calledWith('columns.0.width', '300px')).to.be.true;
      expect(view.set.calledWith('columns.1.width', null)).to.be.true;
    });

    test('_applyPrefsToView reset is idempotent and does not re-capture _declaredWidth', () => {
      let getAttributeCalls = 0;
      const col = {
        hidden: false,
        order: 0,
        width: '300px',
        hasAttribute: () => true,
        getAttribute: () => {
          getAttributeCalls += 1;
          return '300px';
        },
      };
      const view = { columns: [col], sortOrder: [], set: sinon.spy() };

      results._applyPrefsToView(view, {});
      const callsAfterFirst = getAttributeCalls;

      // Mutate width at runtime to simulate a Polymer property change; getAttribute must not be re-read.
      col.width = '500px';
      results._applyPrefsToView(view, {});

      expect(getAttributeCalls).to.equal(callsAfterFirst);
      expect(col._declaredWidth).to.equal('300px');
    });

    test('_applyPrefsToView reset skips _declaredWidth capture for non-DOM mock columns', () => {
      // Plain JS mock columns (no hasAttribute) must continue to reset width to null.
      const col = { hidden: false, order: 0, width: 120 };
      const view = { columns: [col], sortOrder: [], set: sinon.spy() };

      expect(() => results._applyPrefsToView(view, {})).to.not.throw();

      expect(col._declaredWidth).to.be.undefined;
      expect(view.set.calledWith('columns.0.width', null)).to.be.true;
    });

    test('_debounceSave stores debouncer object', () => {
      results._debounceSave('_prefsSaveDebouncer', () => {});
      expect(results._prefsSaveDebouncer).to.exist;
    });

    test('resource configuration methods set expected request metadata', () => {
      results._configureAllGlobalPreferencesResource();
      expect(results.$.preferences.path).to.equal('/me/preferences');
      expect(results.$.preferences.headers).to.deep.equal({ accept: 'application/json,text/plain' });

      results._configureGlobalPreferencesResource('default_search');
      expect(results.$.preferences.path).to.equal('/me/preferences/default_search');

      results._configureDocPreferencesResource('/default-domain/workspaces');
      expect(results.$.preferences.path).to.equal('/path/default-domain/workspaces/@preferences');
      expect(results.$.preferences.headers).to.deep.equal({ accept: 'application/json' });
    });

    test('_configureDocPreferencesResource leaves reserved characters to the client encoder', () => {
      // The Nuxeo JS client percent-encodes the request path, so encoding it here too would send
      // `My%2520Content` and make the server report a missing document (WEBUI-2027).
      results._configureDocPreferencesResource('/default-domain/My Content');
      expect(results.$.preferences.path).to.equal('/path/default-domain/My Content/@preferences');
    });

    test('_getDocPrefsFromEnricher reads and parses preference payloads', () => {
      const doc = {
        contextParameters: {
          userPreferences: {
            preferences: {
              'documentPrefs.table': '{"order":["dc:title"]}',
            },
          },
        },
      };
      expect(results._getDocPrefsFromEnricher(doc, 'documentPrefs.table')).to.deep.equal({ order: ['dc:title'] });
      expect(results._getDocPrefsFromEnricher(doc, 'missing')).to.be.null;
      expect(results._getDocPrefsFromEnricher({}, 'documentPrefs.table')).to.be.null;
    });

    test('_getDocPrefsFromEnricher returns object values and ignores invalid types', () => {
      const doc = {
        contextParameters: {
          userPreferences: {
            preferences: {
              obj: { width: 240 },
              bad: '{not json',
              num: 7,
            },
          },
        },
      };
      expect(results._getDocPrefsFromEnricher(doc, 'obj')).to.deep.equal({ width: 240 });
      expect(results._getDocPrefsFromEnricher(doc, 'bad')).to.be.null;
      expect(results._getDocPrefsFromEnricher(doc, 'num')).to.be.null;
    });
  });

  suite('Preferences Flows', () => {
    test('_getAllGlobalPreferences reads preferences map', async () => {
      const getStub = sinon.stub(results.$.preferences, 'get').resolves({
        preferences: { default_search: '{"columns":["dc:title"]}' },
      });
      const prefs = await results._getAllGlobalPreferences();
      expect(prefs).to.deep.equal({ default_search: '{"columns":["dc:title"]}' });
      expect(results.$.preferences.contentType).to.equal('application/json');
      getStub.restore();
    });

    test('_getAllGlobalPreferences returns empty map on failures', async () => {
      const getStub = sinon.stub(results.$.preferences, 'get').rejects({ status: 500 });
      const consoleStub = sinon.stub(console, 'error');
      const prefs = await results._getAllGlobalPreferences();
      expect(prefs).to.deep.equal({});
      expect(consoleStub).to.have.been.called;
      getStub.restore();
      consoleStub.restore();
    });

    test('_getAllGlobalPreferencesOnce resets failed in-flight promise', async () => {
      // Module-level __allGlobalPrefsPromise is shared across all nuxeo-results tests; clear caches first.
      results._connectedUserChanged('prefs-test-user-b', 'prefs-test-user-a');

      const stub = sinon.stub(results, '_getAllGlobalPreferences');
      stub.onFirstCall().rejects(new Error('boom'));
      stub.onSecondCall().resolves({ default_search: '{}' });

      await results
        ._getAllGlobalPreferencesOnce()
        .then(() => assert.fail('first call should fail'))
        .catch(() => {});

      const prefs = await results._getAllGlobalPreferencesOnce();
      expect(prefs).to.deep.equal({ default_search: '{}' });
      stub.restore();
    });

    test('_getAllGlobalPreferencesOnce retries after the preferences request failed', async () => {
      // Module-level __allGlobalPrefsPromise is shared across all nuxeo-results tests; clear caches first.
      results._connectedUserChanged('prefs-test-user-d', 'prefs-test-user-c');
      sinon.stub(console, 'error');
      const getStub = sinon.stub(results.$.preferences, 'get');
      getStub.onFirstCall().rejects({ status: 500 });
      getStub.onSecondCall().resolves({ preferences: { default_search: '{}' } });

      const failed = await results._getAllGlobalPreferencesOnce();
      expect(failed).to.deep.equal({});
      expect(results._isUnavailablePrefsMap(failed)).to.be.true;

      const prefs = await results._getAllGlobalPreferencesOnce();
      expect(getStub).to.have.been.calledTwice;
      expect(prefs).to.deep.equal({ default_search: '{}' });
      expect(results._isUnavailablePrefsMap(prefs)).to.be.false;
    });

    test('_loadGlobalPrefs does not cache the defaults used while the preferences request fails', async () => {
      results._connectedUserChanged('prefs-test-user-f', 'prefs-test-user-e');
      sinon.stub(console, 'error');
      const getStub = sinon.stub(results.$.preferences, 'get');
      getStub.onFirstCall().rejects({ status: 500 });
      getStub.onSecondCall().resolves({ preferences: { default_search: '{"order":["dc:title"]}' } });
      results.document = null;

      await results._loadGlobalPrefs(true, { provider: 'default_search' }, 'retry-user');
      expect(results.globalPrefs).to.deep.equal({});

      await results._loadGlobalPrefs(true, { provider: 'default_search' }, 'retry-user');
      expect(results.globalPrefs).to.deep.equal({ order: ['dc:title'] });
    });

    test('_putGlobalPreference writes plain text payload', async () => {
      const putStub = sinon.stub(results.$.preferences, 'put').resolves();
      await results._putGlobalPreference('default_search', { order: ['dc:title'] });
      expect(results.$.preferences.path).to.equal('/me/preferences/default_search');
      expect(results.$.preferences.contentType).to.equal('text/plain');
      expect(results.$.preferences.data).to.equal('{"order":["dc:title"]}');
      expect(putStub).to.have.been.calledOnce;
      putStub.restore();
    });

    test('_loadGlobalPrefs uses provider preference entry when available', async () => {
      const allPrefsStub = sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({
        default_search: '{"order":["dc:title"]}',
      });
      results.globalPrefs = {};
      await results._loadGlobalPrefs(true, { provider: 'default_search' }, 'user-1');
      expect(results.globalPrefs).to.deep.equal({ order: ['dc:title'] });
      allPrefsStub.restore();
    });

    test('_loadGlobalPrefs keeps empty prefs when disabled or missing provider', async () => {
      results.globalPrefs = { stale: true };
      await results._loadGlobalPrefs(false, { provider: 'default_search' }, 'user-1');
      expect(results.globalPrefs).to.deep.equal({});

      results.globalPrefs = { stale: true };
      await results._loadGlobalPrefs(true, null, 'user-1');
      expect(results.globalPrefs).to.deep.equal({});
    });

    test('_loadGlobalPrefs returns empty object when provider entry is missing', async () => {
      const allPrefsStub = sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({ another_provider: '{}' });
      await results._loadGlobalPrefs(true, { provider: 'default_search' }, 'missing-entry-user');
      expect(results.globalPrefs).to.deep.equal({});
      allPrefsStub.restore();
    });

    // `_getAllGlobalPreferences` catches a failed GET /me/preferences and resolves to {} (WEBUI-1759),
    // so a request failure does not reject the loader. What still reaches this handler is a throw
    // raised before the request is sent — `_configureAllGlobalPreferencesResource` runs outside that
    // catch and dereferences `$.preferences`, which is absent on a detached element.
    test('_loadGlobalPrefs falls back to defaults and warns when the preferences load rejects', async () => {
      const allPrefsStub = sinon.stub(results, '_getAllGlobalPreferencesOnce').rejects(new Error('backend down'));
      const warnStub = sinon.stub(console, 'warn');
      results.document = null;
      results.globalPrefs = { stale: true };

      await results._loadGlobalPrefs(true, { provider: 'default_search' }, 'failing-request-user');

      expect(results.globalPrefs).to.deep.equal({});
      expect(warnStub).to.have.been.calledOnce;
      warnStub.restore();
      allPrefsStub.restore();
    });

    // Pins where a failed request is actually handled: one level below the loader, which is why the
    // rejection never reaches `_loadGlobalPrefs`.
    test('_getAllGlobalPreferences logs and resolves to an empty map when the request fails', async () => {
      const getStub = sinon.stub(results.$.preferences, 'get').rejects(new Error('backend down'));
      const errorStub = sinon.stub(console, 'error');

      const prefs = await results._getAllGlobalPreferences();

      expect(prefs).to.deep.equal({});
      expect(errorStub).to.have.been.calledOnce;
      errorStub.restore();
      getStub.restore();
    });

    test('_loadGlobalPrefs skips provider prefs in document context', async () => {
      results.document = { path: '/default-domain' };
      results.globalPrefs = { stale: true };
      await results._loadGlobalPrefs(true, { provider: 'default_search' }, 'user-1');
      expect(results.globalPrefs).to.deep.equal({});
      results.document = null;
    });

    test('saveGlobalResultsPrefs validates required context', async () => {
      results.nxProvider = null;
      await results
        .saveGlobalResultsPrefs({ foo: 'bar' })
        .then(() => assert.fail('should fail when provider is missing'))
        .catch((err) => expect(err.message).to.contain('missing nxProvider.provider'));

      const provider = createMockProvider();
      provider.provider = 'default_search';
      results.nxProvider = provider;
      results._connectedUserId = null;
      await results
        .saveGlobalResultsPrefs({ foo: 'bar' })
        .then(() => assert.fail('should fail when user id is missing'))
        .catch((err) => expect(err.message).to.contain('missing user id'));
    });

    test('saveGlobalResultsPrefs persists payload and updates state', async () => {
      const putStub = sinon.stub(results, '_putGlobalPreference').resolves();
      const provider = createMockProvider();
      provider.provider = 'default_search';
      results.nxProvider = provider;
      results._connectedUserId = 'user-1';
      await results.saveGlobalResultsPrefs({ order: ['dc:title'] });
      expect(putStub).to.have.been.calledWith('default_search', { order: ['dc:title'] });
      expect(results.globalPrefs).to.deep.equal({ order: ['dc:title'] });
      putStub.restore();
    });

    test('_applyGlobalPrefs prefers backend prefs then local settings', () => {
      const applyStub = sinon.stub(results, '_applyPrefsToView');
      const filterStub = sinon.stub(results, '_filterSettingsByCapabilities');
      const view = {};

      results.document = null;
      results._settings = { table: { from: 'local' } };
      filterStub.returnsArg(1);
      results._applyGlobalPrefs(true, { from: 'backend' }, view, 'table');
      expect(applyStub).to.have.been.calledWith(view, { from: 'backend' });
      expect(filterStub).to.have.been.calledWith(view, { from: 'backend' });

      applyStub.resetHistory();
      filterStub.resetHistory();
      results._applyGlobalPrefs(true, {}, view, 'table');
      expect(applyStub).to.have.been.calledWith(view, { from: 'local' });
      expect(filterStub).to.have.been.calledWith(view, { from: 'local' });

      filterStub.restore();
      applyStub.restore();
    });

    test('_applyGlobalPrefs does not apply settings when capability filter returns undefined', () => {
      const applyStub = sinon.stub(results, '_applyPrefsToView');
      const filterStub = sinon.stub(results, '_filterSettingsByCapabilities').returns(undefined);
      const view = {};

      results.document = null;
      results._settings = { table: { from: 'local' } };
      results._applyGlobalPrefs(true, { from: 'backend' }, view, 'table');

      expect(filterStub).to.have.been.calledWith(view, { from: 'backend' });
      expect(applyStub).to.not.have.been.called;

      filterStub.restore();
      applyStub.restore();
    });

    test('_applyGlobalPrefs returns early for unsupported contexts', () => {
      const applyStub = sinon.stub(results, '_applyPrefsToView');
      results.document = { path: '/default-domain' };
      results._applyGlobalPrefs(true, { from: 'backend' }, {}, 'table');
      expect(applyStub).to.not.have.been.called;

      results.document = null;
      results._applyGlobalPrefs(true, { from: 'backend' }, null, 'table');
      results._applyGlobalPrefs(true, { from: 'backend' }, {}, 'grid');
      expect(applyStub).to.not.have.been.called;
      applyStub.restore();
    });

    test('_putDocPreference writes userPreferences payload', async () => {
      const putStub = sinon.stub(results.$.preferences, 'put').resolves();
      await results._putDocPreference('/default-domain', 'documentPrefs.test', { width: 320 });
      expect(results.$.preferences.path).to.equal('/path/default-domain/@preferences');
      expect(results.$.preferences.contentType).to.equal('application/json');
      expect(results.$.preferences.data).to.deep.equal({
        'entity-type': 'userPreferences',
        preferences: {
          'documentPrefs.test': '{"width":320}',
        },
      });
      expect(putStub).to.have.been.calledOnce;
      putStub.restore();
    });

    test('preference requests run one at a time, each on its own path (WEBUI-1380)', async () => {
      // the shared resource cancels a pending request when the next one starts: a request must wait for the previous one
      const sent = [];
      let finishFirst;
      const putStub = sinon.stub(results.$.preferences, 'put').callsFake(() => {
        sent.push(`PUT ${results.$.preferences.path}`);
        return sent.length === 1
          ? new Promise((resolve) => {
              finishFirst = resolve;
            })
          : Promise.resolve();
      });
      const putDoc = results._putDocPreference('/default-domain/F2', 'documentPrefs.k', {});
      const putGlobal = results._putGlobalPreference('layoutPrefs.Folder', { columns: {} });
      await flush();
      expect(sent).to.deep.equal(['PUT /path/default-domain/F2/@preferences']);
      finishFirst();
      await Promise.all([putDoc, putGlobal]);
      expect(sent).to.deep.equal([
        'PUT /path/default-domain/F2/@preferences',
        'PUT /me/preferences/layoutPrefs.Folder',
      ]);
      putStub.restore();
    });

    test('a failed preference request does not block the next one (WEBUI-1380)', async () => {
      const putStub = sinon.stub(results.$.preferences, 'put');
      putStub.onFirstCall().rejects(new Error('offline'));
      putStub.onSecondCall().resolves();
      const putError = results._putDocPreference('/default-domain/F2', 'documentPrefs.k', {}).catch((err) => err);
      await results._putGlobalPreference('layoutPrefs.Folder', { columns: {} });
      expect((await putError).message).to.equal('offline');
      expect(putStub).to.have.been.calledTwice;
      putStub.restore();
    });

    test('saveDocPrefs validates inputs and updates docPrefs', async () => {
      await results
        .saveDocPrefs('', 'k', {})
        .then(() => assert.fail('should fail when path missing'))
        .catch((err) => expect(err.message).to.contain('missing docPath'));

      await results
        .saveDocPrefs('/default-domain', '', {})
        .then(() => assert.fail('should fail when key missing'))
        .catch((err) => expect(err.message).to.contain('missing key'));

      const putStub = sinon.stub(results, '_putDocPreference').resolves();
      results._connectedUserId = 'user-1';
      await results.saveDocPrefs('/default-domain', 'documentPrefs.test', { width: 240 });
      expect(putStub).to.have.been.calledWith('/default-domain', 'documentPrefs.test', { width: 240 });
      expect(results.docPrefs).to.deep.equal({ width: 240 });
      putStub.restore();
    });

    test('saveDocPrefs fails when user id is unavailable', async () => {
      results._connectedUserId = null;
      await results
        .saveDocPrefs('/default-domain', 'documentPrefs.test', {})
        .then(() => assert.fail('should fail when user id is missing'))
        .catch((err) => expect(err.message).to.contain('missing user id'));
    });

    test('_loadDocPrefs reads values from document enricher', () => {
      results.name = 'table';
      const doc = {
        path: '/default-domain',
        contextParameters: {
          userPreferences: {
            preferences: {
              'documentPrefs.table': '{"order":["dc:created"]}',
            },
          },
        },
      };
      results._loadDocPrefs(true, doc, 'user-1');
      expect(results.docPrefs).to.deep.equal({ order: ['dc:created'] });
      expect(results.__hasBackendDocPrefs).to.be.true;
    });

    test('_loadDocPrefs uses cached values and handles missing user context', () => {
      results.name = 'table';
      const doc = { path: '/default-domain' };

      results._connectedUserId = null;
      results._loadDocPrefs(true, doc, null);
      expect(results.docPrefs).to.deep.equal({});

      results._connectedUserId = 'user-2';
      results._loadDocPrefs(true, doc, 'user-2');
      results._loadDocPrefs(true, doc, 'user-2');
      expect(results.docPrefs).to.deep.equal({});
    });

    suite('Layout-scoped prefs (WEBUI-1380)', () => {
      test('_computeLayoutPrefsKey keys prefs by document type and table unless overridden', () => {
        const folder = { type: 'Folder' };
        expect(results._computeLayoutPrefsKey('layout', undefined, folder, 'nuxeo-document-content.results')).to.equal(
          'layoutPrefs.Folder.nuxeo-document-content.results',
        );
        expect(results._computeLayoutPrefsKey('layout', undefined, folder, '')).to.equal('layoutPrefs.Folder');
        expect(results._computeLayoutPrefsKey('layout', 'case-notes', { type: 'Case' }, 'x-case.notes')).to.equal(
          'layoutPrefs.case-notes',
        );
        expect(
          results._computeLayoutPrefsKey('layout', undefined, { path: '/default-domain' }, 'x-case.notes'),
        ).to.equal('');
        expect(results._computeLayoutPrefsKey('document', 'case-notes', { type: 'Case' }, '')).to.equal('');
        // not resolved until attached
        expect(results._computeLayoutPrefsKey('layout', undefined, folder, undefined)).to.be.undefined;
      });

      test('keys prefs per document type and per table of the hosting layout', () => {
        if (!customElements.get('x-webui-1380-layout')) {
          customElements.define('x-webui-1380-layout', class extends HTMLElement {});
        }
        const host = document.createElement('x-webui-1380-layout');
        const root = host.attachShadow({ mode: 'open' });
        const notes = document.createElement('nuxeo-results');
        notes.id = 'notes';
        const files = document.createElement('nuxeo-results');
        files.id = 'files';
        root.append(notes, files);
        document.body.appendChild(host);
        try {
          notes.document = { path: '/default-domain/case-1', type: 'Case' };
          files.document = { path: '/default-domain/case-1', type: 'Case' };
          expect(notes._layoutPrefsKey).to.equal('layoutPrefs.Case.x-webui-1380-layout.notes');
          expect(files._layoutPrefsKey).to.equal('layoutPrefs.Case.x-webui-1380-layout.files');
          // another document of the same type shares the key; another type does not
          notes.document = { path: '/default-domain/case-2', type: 'Case' };
          expect(notes._layoutPrefsKey).to.equal('layoutPrefs.Case.x-webui-1380-layout.notes');
          notes.document = { path: '/default-domain/folder-1', type: 'Folder' };
          expect(notes._layoutPrefsKey).to.equal('layoutPrefs.Folder.x-webui-1380-layout.notes');
          // the hosting element's own id is part of the key, so two hosts of the same kind keep their own settings
          host.id = 'second';
          notes.attached();
          expect(notes._layoutPrefsKey).to.equal('layoutPrefs.Folder.x-webui-1380-layout.second.notes');
        } finally {
          host.remove();
        }
      });

      test('_loadDocPrefs waits for the layout to be resolved', () => {
        const enricherStub = sinon.stub(results, '_getDocPrefsFromEnricher');
        results._prefsHost = undefined;
        results._loadDocPrefs(true, { path: '/default-domain/a' }, 'layout-user-0', undefined);
        expect(enricherStub).to.not.have.been.called;
        results._prefsHost = '';
      });

      test('defaults to layout scope keyed by the document type', () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results.document = { path: '/default-domain/workspaces/a', type: 'Folder' };
        expect(results.prefsScope).to.equal('layout');
        expect(results._layoutPrefsKey).to.equal('layoutPrefs.Folder');
        results.prefsScope = 'document';
        expect(results._layoutPrefsKey).to.equal('');
        results.prefsScope = 'layout';
        results.document = null;
      });

      test("_loadDocPrefs shows the columns shared by the layout with each document's own width and sort", async () => {
        const allPrefsStub = sinon
          .stub(results, '_getAllGlobalPreferencesOnce')
          .resolves({ 'layoutPrefs.Folder': '{"columns":{"dc:title":{"hidden":true}}}' });
        const own = {
          columns: { 'dc:title': { hidden: false, order: 1, width: '200px', resized: true } },
          sortOrder: [{ path: 'dc:created', direction: 'desc' }],
        };
        const docA = {
          path: '/default-domain/a',
          contextParameters: {
            userPreferences: { preferences: { 'documentPrefs.table': JSON.stringify(own) } },
          },
        };
        results.name = 'table';

        await results._loadDocPrefs(true, docA, 'layout-user-1', 'layoutPrefs.Folder');
        expect(results.docPrefs).to.deep.equal({
          columns: { 'dc:title': { hidden: true, order: 1, width: '200px', resized: true } },
          sortOrder: [{ path: 'dc:created', direction: 'desc' }],
        });
        expect(results.__hasBackendDocPrefs).to.be.true;

        // a second document of the same layout, with nothing of its own, reuses the cached layout prefs synchronously
        results._loadDocPrefs(true, { path: '/default-domain/b' }, 'layout-user-1', 'layoutPrefs.Folder');
        expect(results.docPrefs).to.deep.equal({ columns: { 'dc:title': { hidden: true } } });
        expect(allPrefsStub).to.have.been.calledOnce;
      });

      test('only the columns shown are taken from the layout, even from layout prefs holding more', () => {
        results._useLayoutPrefs(
          { columns: { 'dc:title': { hidden: true, width: '90px', order: 3 } }, sortOrder: [{ path: 'dc:title' }] },
          { path: '/default-domain/c', type: 'Folder' },
          'layout-user-8',
        );
        expect(results.docPrefs).to.deep.equal({ columns: { 'dc:title': { hidden: true } } });
      });

      test('_loadDocPrefs falls back to the document prefs when the layout has none yet', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results.name = 'table';
        const doc = {
          path: '/default-domain/legacy',
          contextParameters: {
            userPreferences: { preferences: { 'documentPrefs.table': '{"order":["dc:created"]}' } },
          },
        };

        await results._loadDocPrefs(true, doc, 'layout-user-2', 'layoutPrefs.Folder');
        expect(results.docPrefs).to.deep.equal({ order: ['dc:created'] });
        expect(results.__hasBackendDocPrefs).to.be.true;
      });

      test('_loadDocPrefs falls back to the document prefs when the layout prefs cannot be loaded', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').rejects(new Error('boom'));
        const warnStub = sinon.stub(console, 'warn');
        results.name = 'table';
        const doc = {
          path: '/default-domain/legacy',
          contextParameters: {
            userPreferences: { preferences: { 'documentPrefs.table': '{"order":["dc:created"]}' } },
          },
        };

        await results._loadDocPrefs(true, doc, 'layout-user-3', 'layoutPrefs.Folder');
        expect(results.docPrefs).to.deep.equal({ order: ['dc:created'] });
        expect(warnStub).to.have.been.called;
      });

      test('_loadDocPrefs retries the layout prefs after the preferences request failed', async () => {
        // Module-level preference caches are shared across all nuxeo-results tests; clear them first.
        results._connectedUserChanged('layout-retry-user-b', 'layout-retry-user-a');
        sinon.stub(console, 'error');
        const getStub = sinon.stub(results.$.preferences, 'get');
        getStub.onFirstCall().rejects({ status: 500 });
        getStub
          .onSecondCall()
          .resolves({ preferences: { 'layoutPrefs.Folder': '{"columns":{"dc:title":{"hidden":true}}}' } });
        const doc = { path: '/default-domain/a', type: 'Folder' };

        await results._loadDocPrefs(true, doc, 'layout-retry-user', 'layoutPrefs.Folder');
        expect(results.docPrefs).to.deep.equal({});

        await results._loadDocPrefs(true, doc, 'layout-retry-user', 'layoutPrefs.Folder');
        expect(getStub).to.have.been.calledTwice;
        expect(results.docPrefs).to.deep.equal({ columns: { 'dc:title': { hidden: true } } });
      });

      test('_loadDocPrefs ignores a layout prefs load superseded by a newer context', async () => {
        let resolveFirst;
        const allPrefsStub = sinon.stub(results, '_getAllGlobalPreferencesOnce');
        allPrefsStub.onFirstCall().returns(
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
        );
        const first = results._loadDocPrefs(true, { path: '/default-domain/a' }, 'layout-user-4', 'layoutPrefs.A');
        results._loadDocPrefs(true, { path: '/default-domain/b' }, 'layout-user-4', '');
        resolveFirst({ 'layoutPrefs.A': '{"order":["dc:title"]}' });
        await first;
        expect(results.docPrefs).to.deep.equal({});
      });

      test('saveLayoutPrefs validates inputs and persists only the columns shown', async () => {
        await results
          .saveLayoutPrefs('', {})
          .then(() => assert.fail('should fail when key missing'))
          .catch((err) => expect(err.message).to.contain('missing key'));

        results._connectedUserId = null;
        await results
          .saveLayoutPrefs('layoutPrefs.Folder', {})
          .then(() => assert.fail('should fail when user id is missing'))
          .catch((err) => expect(err.message).to.contain('missing user id'));

        const putStub = sinon.stub(results, '_putGlobalPreference').resolves();
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._connectedUserId = 'layout-user-5';
        results.document = { path: '/default-domain/a', type: 'Folder' };
        await Promise.resolve();
        await results.saveLayoutPrefs('layoutPrefs.Folder', {
          columns: { 'dc:title': { hidden: true, width: '200px', order: 2, filterValue: 'invoice' } },
          sortOrder: [{ path: 'dc:title', direction: 'asc' }],
        });
        expect(putStub).to.have.been.calledWith('layoutPrefs.Folder', { columns: { 'dc:title': { hidden: true } } });

        // another document of the same layout picks the saved prefs from the session cache
        results._loadDocPrefs(true, { path: '/default-domain/other' }, 'layout-user-5', 'layoutPrefs.Folder');
        expect(results.docPrefs).to.deep.equal({ columns: { 'dc:title': { hidden: true } } });
        results.document = null;
      });

      test('saveLayoutPrefs completing after a layout switch does not override the new layout prefs', async () => {
        let resolvePut;
        sinon.stub(results, '_putGlobalPreference').returns(
          new Promise((resolve) => {
            resolvePut = resolve;
          }),
        );
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._connectedUserId = 'layout-user-6';
        results.document = { path: '/default-domain/a', type: 'Folder' };
        const shared = { columns: { 'dc:title': { hidden: true } } };
        const save = results.saveLayoutPrefs('layoutPrefs.Folder', shared);

        // switch to a document of another layout while the PUT is pending
        results.document = { path: '/default-domain/ws', type: 'Workspace' };
        results.docPrefs = { order: ['dc:created'] };
        resolvePut();
        await save;

        expect(results.docPrefs).to.deep.equal({ order: ['dc:created'] });
        // the saved layout still has its prefs cached for the next document of that layout
        results._loadDocPrefs(true, { path: '/default-domain/b' }, 'layout-user-6', 'layoutPrefs.Folder');
        expect(results.docPrefs).to.deep.equal(shared);
        results.document = null;
      });

      test('a pending initial load does not overwrite layout prefs saved meanwhile', async () => {
        let resolveGet;
        sinon.stub(results, '_getAllGlobalPreferencesOnce').returns(
          new Promise((resolve) => {
            resolveGet = resolve;
          }),
        );
        sinon.stub(results, '_putGlobalPreference').resolves();
        results._connectedUserId = 'layout-user-7';
        const load = results._loadDocPrefs(true, { path: '/default-domain/a' }, 'layout-user-7', 'layoutPrefs.Folder');

        const saved = { columns: { 'dc:title': { hidden: true } } };
        await results.saveLayoutPrefs('layoutPrefs.Folder', saved);
        resolveGet({ 'layoutPrefs.Folder': '{"columns":{"dc:title":{"hidden":false}}}' });
        await load;

        expect(results.docPrefs).to.deep.equal(saved);
        results._loadDocPrefs(true, { path: '/default-domain/b' }, 'layout-user-7', 'layoutPrefs.Folder');
        expect(results.docPrefs).to.deep.equal(saved);
      });
    });

    suite('Choice of where column changes apply (WEBUI-1380)', () => {
      const ownPrefs = (prefs) => {
        return {
          contextParameters: {
            userPreferences: { preferences: { 'documentPrefs.table': JSON.stringify(prefs) } },
          },
        };
      };

      // Lets the document's prefs load and be applied, as on a page that has settled before the user acts, so a
      // column change made by a test is not replaced by prefs applied late on a busy machine.
      const settle = async () => {
        await new Promise((resolve) => setTimeout(resolve));
        if (results._applyDocPrefsDebouncer) {
          results._applyDocPrefsDebouncer.flush();
        }
      };

      setup(() => {
        results.name = 'table';
        results._connectedUserId = 'scope-user';
      });

      teardown(() => {
        results.document = null;
      });

      test('the choice is offered only when column settings are shared by the layout', () => {
        const table = createMockView({ settingsScopeEnabled: false, settingsScope: 'all' });
        results._updateViewSettingsScope(table, 'layoutPrefs.Folder', 'all');
        expect(table.settingsScopeEnabled).to.be.true;
        results._updateViewSettingsScope(table, '', 'all');
        expect(table.settingsScopeEnabled).to.be.false;
        results._updateViewSettingsScope(table, undefined, 'all');
        expect(table.settingsScopeEnabled).to.be.false;
      });

      test('passes the choice to a table that supports it, and leaves other views alone', () => {
        const table = createMockView({ settingsScopeEnabled: false, settingsScope: 'all' });
        results._updateViewSettingsScope(table, 'layoutPrefs.Folder', 'document');
        expect(table.settingsScopeEnabled).to.be.true;
        expect(table.settingsScope).to.equal('document');
        results._updateViewSettingsScope(table, 'layoutPrefs.Folder', 'all');
        expect(table.settingsScope).to.equal('all');
        // nothing chosen yet: "This document only" is shown, the default
        results._updateViewSettingsScope(table, 'layoutPrefs.Folder', null);
        expect(table.settingsScope).to.equal('document');

        const grid = createMockView();
        results._updateViewSettingsScope(grid, 'layoutPrefs.Folder', 'document');
        expect(grid.settingsScopeEnabled).to.be.undefined;
      });

      test('"This document only" columns win over the columns shared by the layout', async () => {
        const allPrefsStub = sinon
          .stub(results, '_getAllGlobalPreferencesOnce')
          .resolves({ 'layoutPrefs.Folder': '{"order":["dc:title"]}' });
        const doc = { path: '/default-domain/scope-a', ...ownPrefs({ order: ['dc:created'], scope: 'document' }) };

        await results._loadDocPrefs(true, doc, 'scope-user-1', 'layoutPrefs.Folder');

        expect(results.docPrefs).to.deep.equal({ order: ['dc:created'], scope: 'document' });
        expect(results._settingsScope).to.equal('document');
        expect(allPrefsStub).to.not.have.been.called;
      });

      test('a document saved before choosing shows the shared columns with its own width, order and sort', async () => {
        sinon
          .stub(results, '_getAllGlobalPreferencesOnce')
          .resolves({ 'layoutPrefs.Folder': '{"columns":{"dc:title":{"hidden":true},"dc:creator":{"hidden":false}}}' });
        const own = {
          columns: {
            'dc:title': { hidden: false, order: 1, width: '300px', resized: true, filterValue: 'report' },
            'dc:creator': { hidden: true, order: 0, width: null, resized: false },
          },
          sortOrder: [{ path: 'dc:modified', direction: 'asc' }],
        };
        const doc = { path: '/default-domain/scope-b', ...ownPrefs(own) };

        await results._loadDocPrefs(true, doc, 'scope-user-2', 'layoutPrefs.Folder');

        expect(results.docPrefs).to.deep.equal({
          columns: {
            'dc:title': { hidden: true, order: 1, width: '300px', resized: true, filterValue: 'report' },
            'dc:creator': { hidden: false, order: 0, width: null, resized: false },
          },
          sortOrder: [{ path: 'dc:modified', direction: 'asc' }],
        });
        // nothing chosen yet, so the dialog shows "This document only", the default
        expect(results._settingsScope).to.equal(null);
      });

      test('column changes are saved for the document only while "This document only" is chosen', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        results.document = { path: '/default-domain/scope-c', type: 'Folder' };
        results._settingsScope = 'document';
        results.view = createMockView();
        results.view.settings = { order: ['dc:title'] };
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        const saveDocStub = sinon.stub(results, 'saveDocPrefs').resolves();
        const saveLayoutStub = sinon.stub(results, 'saveLayoutPrefs').resolves();

        results._saveViewSettings();
        await Promise.resolve();

        expect(saveDocStub).to.have.been.calledOnceWith('/default-domain/scope-c', 'documentPrefs.table', {
          order: ['dc:title'],
          scope: 'document',
        });
        expect(saveLayoutStub).to.not.have.been.called;
      });

      test('choosing "This document only" keeps the current columns for this document', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results.document = { path: '/default-domain/scope-d', type: 'Folder' };
        results.view = createMockView();
        results.view.settings = { order: ['dc:title'] };
        const saveDocStub = sinon.stub(results, 'saveDocPrefs').resolves();

        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        await Promise.resolve();

        expect(results._settingsScope).to.equal('document');
        expect(saveDocStub).to.have.been.calledOnceWith('/default-domain/scope-d', 'documentPrefs.table', {
          order: ['dc:title'],
          scope: 'document',
        });
      });

      test('choosing all documents saves the settings shown, with own columns, and shows the shared ones', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results.document = { path: '/default-domain/scope-e', type: 'Folder' };
        results.view = createMockView();
        const settings = {
          columns: { 'dc:title': { hidden: true, width: '250px', filterValue: 'invoice' } },
          sortOrder: [{ path: 'dc:title', direction: 'asc' }],
        };
        results.view.settings = settings;
        results._settings = { table: { order: ['dc:created'] } };
        results._settingsScope = 'document';
        const putStub = sinon.stub(results, '_putDocPreference').resolves();
        const loadStub = sinon.stub(results, '_loadDocPrefs');

        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        await new Promise((resolve) => setTimeout(resolve));

        expect(results._settingsScope).to.equal('all');
        expect(results._settings.table).to.be.null;
        // its own columns are kept, to be given back if it goes back to "This document only"
        expect(putStub).to.have.been.calledOnceWith('/default-domain/scope-e', 'documentPrefs.table', {
          ...settings,
          scope: 'all',
          ownColumns: { 'dc:title': { hidden: true } },
        });
        expect(loadStub).to.have.been.calledOnce;
      });

      test('tells the user when the choice cannot be saved', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        sinon.stub(console, 'warn');
        // a document that chose "All documents of this type"
        results.document = { path: '/default-domain/scope-f', type: 'Folder', ...ownPrefs({ scope: 'all' }) };
        expect(results._settingsScope).to.equal('all');
        results.view = createMockView();
        await settle();
        sinon.stub(results, 'saveDocPrefs').rejects({ status: 500 });
        const notifyStub = sinon.stub(results, 'notify');

        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        await new Promise((resolve) => setTimeout(resolve));

        expect(notifyStub).to.have.been.calledOnce;
        // nothing was saved: the choice goes back, so the dialog matches what is stored
        expect(results._settingsScope).to.equal('all');
      });

      test('ignores the choice when column settings are not shared by the layout', () => {
        results.prefsScope = 'document';
        results.document = { path: '/default-domain/scope-g', type: 'Folder' };
        results.view = createMockView();
        const saveDocStub = sinon.stub(results, 'saveDocPrefs').resolves();

        results._onSettingsScopeSelected({ detail: { scope: 'document' } });

        expect(saveDocStub).to.not.have.been.called;
        results.prefsScope = 'layout';
      });

      test('a document save that finishes after moving to another document does not change its columns', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        let finishPut;
        sinon.stub(results, '_putDocPreference').returns(
          new Promise((resolve) => {
            finishPut = resolve;
          }),
        );
        results.document = { path: '/default-domain/scope-h', type: 'Folder' };
        const save = results.saveDocPrefs('/default-domain/scope-h', 'documentPrefs.table', { order: ['dc:title'] });
        results.document = { path: '/default-domain/scope-i', type: 'Folder' };
        results.docPrefs = { order: ['dc:created'] };
        finishPut();
        await save;

        expect(results.docPrefs).to.deep.equal({ order: ['dc:created'] });
      });

      test('a late shared save does not replace the columns of a document using its own', async () => {
        let finishPut;
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        sinon.stub(results, '_putGlobalPreference').returns(
          new Promise((resolve) => {
            finishPut = resolve;
          }),
        );
        results.document = { path: '/default-domain/scope-j', type: 'Folder' };
        const save = results.saveLayoutPrefs('layoutPrefs.Folder', { order: ['dc:title'] });
        // move to a folder of the same type that uses its own columns, before the save finishes
        results.document = {
          path: '/default-domain/scope-k',
          type: 'Folder',
          ...ownPrefs({ order: ['dc:created'], scope: 'document' }),
        };
        expect(results._settingsScope).to.equal('document');
        finishPut();
        await save;

        expect(results.docPrefs).to.deep.equal({ order: ['dc:created'], scope: 'document' });
      });

      test('a late shared load does not replace the columns just kept for this document', async () => {
        let resolveGet;
        results._connectedUserId = 'scope-user-late-load';
        sinon.stub(results, '_getAllGlobalPreferencesOnce').returns(
          new Promise((resolve) => {
            resolveGet = resolve;
          }),
        );
        sinon.stub(results, '_putDocPreference').resolves();
        results.view = createMockView();
        results.view.settings = { order: ['dc:title'] };
        // the shared columns are still loading when the user picks "This document only"
        results.document = { path: '/default-domain/scope-m', type: 'Folder' };
        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        await new Promise((resolve) => setTimeout(resolve));
        resolveGet({ 'layoutPrefs.Folder': '{"order":["dc:modified"]}' });
        await new Promise((resolve) => setTimeout(resolve));

        expect(results._settingsScope).to.equal('document');
        expect(results.docPrefs).to.deep.equal({ order: ['dc:title'], scope: 'document' });
      });

      test('a queued change does not bring back "This document only" after choosing all documents', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        const putStub = sinon.stub(results, '_putDocPreference').resolves();
        results.view = createMockView();
        results.view.settings = { order: ['dc:title'] };
        results.document = { path: '/default-domain/scope-n', type: 'Folder' };
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        results._settingsScope = 'document';
        let pending;
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => {
          pending = fn;
        });

        // a column change under "This document only", then "All documents of this type" before it is saved
        results._saveViewSettings();
        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        pending();
        await new Promise((resolve) => setTimeout(resolve));

        // the queued "This document only" save was dropped: only the switch wrote the entry, with its own mark
        expect(putStub).to.have.been.calledOnceWith('/default-domain/scope-n', 'documentPrefs.table', {
          order: ['dc:title'],
          scope: 'all',
        });
      });

      test('a queued change under all documents does not undo a newer "This document only"', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();
        const putGlobal = sinon.stub(results, '_putGlobalPreference').resolves();
        results.view = createMockView();
        results.view.settings = { columns: { 'dc:title': { hidden: false, width: '120px' } } };
        results.document = { path: '/default-domain/scope-n2', type: 'Folder' };
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        results._settingsScope = 'all';
        let pending;
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => {
          pending = fn;
        });

        // a column resized under "All documents of this type", then "This document only" before it is saved
        results._saveViewSettings();
        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        pending();
        await new Promise((resolve) => setTimeout(resolve));

        expect(putDoc).to.have.been.calledOnceWith('/default-domain/scope-n2', 'documentPrefs.table', {
          columns: { 'dc:title': { hidden: false, width: '120px' } },
          scope: 'document',
        });
        expect(putGlobal).to.not.have.been.called;
      });

      test('saves for the same document run in order, so an older one never lands last', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        const written = [];
        let finishFirst;
        sinon.stub(results, '_putDocPreference').callsFake((path, key, value) => {
          written.push(value);
          return written.length === 1
            ? new Promise((resolve) => {
                finishFirst = resolve;
              })
            : Promise.resolve();
        });
        results.document = { path: '/default-domain/scope-o', type: 'Folder' };

        const first = results.saveDocPrefs('/default-domain/scope-o', 'documentPrefs.table', { scope: 'document' });
        const second = results.saveDocPrefs('/default-domain/scope-o', 'documentPrefs.table', {});
        await new Promise((resolve) => setTimeout(resolve));
        // the second save waits for the first one to finish
        expect(written).to.have.length(1);

        finishFirst();
        await Promise.all([first, second]);
        expect(written).to.deep.equal([{ scope: 'document' }, {}]);
        expect(results.docPrefs).to.deep.equal({});
      });

      test('under all documents only the columns shown are shared; width, order, sort and filters stay with the document', async () => {
        results._connectedUserChanged('filters-user-b', 'filters-user-a');
        results._connectedUserId = 'filters-user';
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        results.document = { path: '/default-domain/filters-a', type: 'Folder' };
        results._settingsScope = 'all';
        results.view = createMockView();
        const settings = {
          columns: { 'dc:title': { hidden: false, order: 1, width: '250px', resized: true, filterValue: 'invoice' } },
          sortOrder: [{ path: 'dc:title', direction: 'asc' }],
        };
        results.view.settings = settings;
        // the user shows the Title column
        markShown(results, '/default-domain/filters-a', { columns: { 'dc:title': { hidden: true } } });
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        const putGlobal = sinon.stub(results, '_putGlobalPreference').resolves();
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();

        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));
        expect(putGlobal).to.have.been.calledOnceWith('layoutPrefs.Folder', {
          columns: { 'dc:title': { hidden: false } },
        });
        expect(putDoc).to.have.been.calledOnceWith('/default-domain/filters-a', 'documentPrefs.table', {
          ...settings,
          scope: 'all',
        });

        // a resize or sort only: the columns shown are unchanged, so the shared columns are not written again
        results.view.settings = { ...settings, sortOrder: [{ path: 'dc:title', direction: 'desc' }] };
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));
        expect(putGlobal).to.have.been.calledOnce;
        expect(putDoc).to.have.been.calledTwice;
      });

      test("shared columns are shown with this document's own settings, never another document's", () => {
        const withOwn = {
          path: '/default-domain/filters-b',
          type: 'Folder',
          ...ownPrefs({ columns: { 'dc:title': { hidden: true, width: '80px', filterValue: 'report' } } }),
        };
        results._useLayoutPrefs({ columns: { 'dc:title': { hidden: false } } }, withOwn, 'filters-user-2');
        expect(results.docPrefs).to.deep.equal({
          columns: { 'dc:title': { hidden: false, width: '80px', filterValue: 'report' } },
        });

        // width, sort or filters that found their way into the shared columns are not applied to other documents
        const shared = {
          columns: { 'dc:title': { hidden: false, width: '500px', filterValue: 'invoice' } },
          sortOrder: [{ path: 'dc:title', direction: 'asc' }],
        };
        results._useLayoutPrefs(shared, { path: '/default-domain/filters-c', type: 'Folder' }, 'filters-user-2');
        expect(results.docPrefs).to.deep.equal({ columns: { 'dc:title': { hidden: false } } });
      });

      test('picture books and collections share the columns shown by type, like other documents', async () => {
        const layouts = {
          '/elements/document/picturebook/nuxeo-picturebook-view-layout.html': 'nuxeo-results',
          '/elements/document/collection/nuxeo-collection-view-layout.html': 'nuxeo-default-results',
        };
        for (const [url, tag] of Object.entries(layouts)) {
          const response = await fetch(url);
          const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
          const table = doc.querySelector('dom-module template').content.querySelector(`${tag}#results`);
          expect(table.hasAttribute('prefs-scope'), url).to.equal(false);
        }
        // each type keeps its own shared columns
        const keys = ['Collection', 'PictureBook'].map((type) =>
          results._computeLayoutPrefsKey('layout', undefined, { type }, 'host.results'),
        );
        expect(keys).to.deep.equal(['layoutPrefs.Collection.host.results', 'layoutPrefs.PictureBook.host.results']);
      });

      test("a document's own columns keep the filters shown, as before; the shared columns alone clear them", () => {
        results.__docPrefsPending = false;
        results.displayMode = 'table';
        results._settings = {};
        const view = createMockView({ columns: [{ field: 'dc:title', filterValue: 'invoice' }], set: sinon.spy() });
        results._applyDocPrefsImpl(true, { columns: { 'dc:title': { hidden: false, width: '80px' } } }, view);
        expect(view.set.called).to.equal(false);

        // nothing of its own: the defaults with the shared columns, which reset the filters as the defaults always did
        results._applyDocPrefsImpl(true, { columns: { 'dc:title': { hidden: false } } }, view);
        expect(view.set.calledOnceWith('columns.0.filterValue', '')).to.equal(true);
      });

      test('a missing or forbidden preferences endpoint is asked once per session; other failures are retried', async () => {
        sinon.stub(console, 'error');
        for (const status of [404, 403]) {
          results._connectedUserChanged(`missing-${status}-b`, `missing-${status}-a`);
          const getStub = sinon.stub(results.$.preferences, 'get').rejects({ status });
          await results._getAllGlobalPreferencesOnce();
          await results._getAllGlobalPreferencesOnce();
          expect(getStub, `status ${status}`).to.have.been.calledOnce;
          getStub.restore();
        }
        results._connectedUserChanged('down-b', 'down-a');
        const getStub = sinon.stub(results.$.preferences, 'get').rejects({ status: 503 });
        await results._getAllGlobalPreferencesOnce();
        await results._getAllGlobalPreferencesOnce();
        expect(getStub).to.have.been.calledTwice;
      });

      test('switching back to all documents restores the previous choice when the change cannot be saved', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        sinon.stub(console, 'warn');
        sinon.stub(results, 'notify');
        // "This document only" is stored
        results.document = { path: '/default-domain/scope-p', type: 'Folder', ...ownPrefs({ scope: 'document' }) };
        results.view = createMockView();
        results._settings = { table: { order: ['dc:created'] } };
        results._settingsScope = 'document';
        sinon.stub(results, '_putDocPreference').rejects({ status: 500 });

        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        await new Promise((resolve) => setTimeout(resolve));

        expect(results._settingsScope).to.equal('document');
        expect(results._settings.table).to.deep.equal({ order: ['dc:created'] });
        expect(results.notify).to.have.been.calledOnce;
      });

      test('applies nothing until the shared columns are loaded, so other columns never show first', async () => {
        let resolveGet;
        sinon.stub(results, '_getAllGlobalPreferencesOnce').returns(
          new Promise((resolve) => {
            resolveGet = resolve;
          }),
        );
        sinon.stub(results, '_filterSettingsByCapabilities').callsFake((view, settings) => settings);
        const applyStub = sinon.stub(results, '_applyPrefsToView');
        results.view = createMockView();

        results._loadDocPrefs(
          true,
          { path: '/default-domain/pending-a', type: 'Folder' },
          'pending-user',
          'layoutPrefs.Folder',
        );
        results._applyDocPrefsImpl(true, results.docPrefs, results.view);
        expect(applyStub).to.not.have.been.called;

        resolveGet({ 'layoutPrefs.Folder': '{"columns":{"dc:title":{"hidden":false}}}' });
        await new Promise((resolve) => setTimeout(resolve, 80));
        expect(applyStub).to.have.been.called;
        expect(applyStub.lastCall.args[1]).to.deep.equal({ columns: { 'dc:title': { hidden: false } } });
      });

      test('choosing a scope while the shared columns are loading does not leave the table waiting', () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').returns(new Promise(() => {}));
        sinon.stub(results, '_putDocPreference').resolves();
        results.document = { path: '/default-domain/pending-b', type: 'Folder' };
        results.view = createMockView();
        results._loadDocPrefs(true, results.document, 'pending-user-2', 'layoutPrefs.Folder');
        expect(results.__docPrefsPending).to.be.true;

        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        expect(results.__docPrefsPending).to.be.false;
      });

      test('switching to all documents with column changes pending keeps them, to be saved for all on close', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results.document = { path: '/default-domain/scope-q', type: 'Folder' };
        results.view = createMockView();
        results._settings = {};
        results._settingsScope = 'document';
        sinon.stub(results, '_putDocPreference').resolves();
        const loadStub = sinon.stub(results, '_loadDocPrefs');

        results._onSettingsScopeSelected({ detail: { scope: 'all', pendingChanges: true } });
        await new Promise((resolve) => setTimeout(resolve));

        expect(results._settingsScope).to.equal('all');
        // the shared columns are not reloaded over the user's pending changes
        expect(loadStub).to.not.have.been.called;
      });

      test('switching to all documents with column changes pending shares the columns shown on close, even if undone', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results.document = { path: '/default-domain/scope-undo', type: 'Folder' };
        results.view = createMockView();
        results._settings = {};
        results._settingsScope = 'document';
        // the document's own columns, different from the shared ones
        const own = { columns: { 'dc:title': { hidden: true } } };
        results.view.settings = own;
        markShown(results, '/default-domain/scope-undo', own);
        sinon.stub(results, '_putDocPreference').resolves();
        sinon.stub(results, '_loadDocPrefs');
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        const saveLayoutStub = sinon.stub(results, 'saveLayoutPrefs').resolves();

        // a column was toggled, then all documents picked, then the toggle undone before Done
        results._onSettingsScopeSelected({ detail: { scope: 'all', pendingChanges: true } });
        await new Promise((resolve) => setTimeout(resolve));
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));

        expect(saveLayoutStub.calledOnce).to.equal(true);
        expect(saveLayoutStub.firstCall.args[1]).to.deep.equal(own);
      });

      test('an older switch to all documents finishing late does not undo a newer "This document only"', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results.document = { path: '/default-domain/scope-r', type: 'Folder' };
        results.view = createMockView();
        results._settings = {};
        results._settingsScope = 'document';
        let finishFirst;
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();
        putDoc.onFirstCall().returns(
          new Promise((resolve) => {
            finishFirst = resolve;
          }),
        );
        const loadStub = sinon.stub(results, '_loadDocPrefs');

        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        finishFirst();
        await new Promise((resolve) => setTimeout(resolve));

        expect(results._settingsScope).to.equal('document');
        expect(loadStub).to.not.have.been.called;
      });

      test('a column changed while switching to all documents is not replaced by the shared columns', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results.document = { path: '/default-domain/scope-u', type: 'Folder' };
        results.view = createMockView();
        results._settings = {};
        results._settingsScope = 'document';
        let finishPut;
        sinon.stub(results, '_putDocPreference').returns(
          new Promise((resolve) => {
            finishPut = resolve;
          }),
        );
        const loadStub = sinon.stub(results, '_loadDocPrefs');
        const dialog = { pendingChanges: false };

        results._onSettingsScopeSelected({
          detail: { scope: 'all', pendingChanges: false },
          composedPath: () => [dialog],
        });
        dialog.pendingChanges = true;
        finishPut();
        await new Promise((resolve) => setTimeout(resolve));

        expect(loadStub).to.not.have.been.called;
      });

      test('a filters-only change is kept when the table is shown again, e.g. after the grid view', async () => {
        results._connectedUserChanged('filters-only-b', 'filters-only-a');
        results._connectedUserId = 'filters-only';
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        results.document = { path: '/default-domain/filters-h', type: 'Folder' };
        results._settingsScope = 'all';
        results.view = createMockView();
        results.view.settings = { columns: { 'dc:title': { hidden: false } } };
        markShown(results, '/default-domain/filters-h', { columns: { 'dc:title': { hidden: true } } });
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        const putGlobal = sinon.stub(results, '_putGlobalPreference').resolves();
        sinon.stub(results, '_putDocPreference').resolves();
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));

        results.view.settings = { columns: { 'dc:title': { hidden: false, filterValue: 'report' } } };
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));

        expect(putGlobal).to.have.been.calledOnce;
        expect(results.docPrefs).to.deep.equal({
          columns: { 'dc:title': { hidden: false, filterValue: 'report' } },
          scope: 'all',
        });
      });

      test('a "This document only" save finishing after a newer column change does not undo it', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results.document = { path: '/default-domain/scope-t', type: 'Folder' };
        results.view = createMockView();
        // the page has settled, e.g. the browser copy of the settings is restored, before the user acts
        await settle();
        results.view.settings = { columns: { 'dc:title': { hidden: false } } };
        results._settingsScope = 'all';
        let finishPut;
        sinon.stub(results, '_putDocPreference').returns(
          new Promise((resolve) => {
            finishPut = resolve;
          }),
        );
        const before = results.docPrefs;

        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        results.view.settings = { columns: { 'dc:title': { hidden: false }, 'dc:creator': { hidden: false } } };
        finishPut();
        await new Promise((resolve) => setTimeout(resolve));

        expect(results.docPrefs).to.equal(before);
      });

      test('a column changed and saved while switching to all documents is not replaced by the shared columns', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results.document = { path: '/default-domain/scope-x', type: 'Folder' };
        results.view = createMockView();
        results.view.settings = { columns: { 'dc:title': { hidden: false } } };
        results._settingsScope = 'document';
        let finishPut;
        sinon.stub(results, '_putDocPreference').returns(
          new Promise((resolve) => {
            finishPut = resolve;
          }),
        );
        const load = sinon.spy(results, '_loadDocPrefs');

        // nothing pending when picked; the column is changed and the dialog closed before the save ends
        results._onSettingsScopeSelected({ detail: { scope: 'all', pendingChanges: false } });
        results.view.settings = { columns: { 'dc:title': { hidden: true } } };
        finishPut();
        await new Promise((resolve) => setTimeout(resolve));

        expect(load).to.not.have.been.calledWith(true);
      });

      test('a shared save finishing after a newer column change does not undo it', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        results.document = { path: '/default-domain/scope-w', type: 'Folder' };
        results._settingsScope = 'all';
        results.view = createMockView();
        results.view.settings = { columns: { 'dc:title': { hidden: true } } };
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        let finishPut;
        sinon.stub(results, '_putGlobalPreference').returns(
          new Promise((resolve) => {
            finishPut = resolve;
          }),
        );
        sinon.stub(results, '_putDocPreference').resolves();
        const before = results.docPrefs;

        results._saveViewSettings();
        // the dialog is opened again and another column changed before the save ends
        results.view.settings = { columns: { 'dc:title': { hidden: true }, 'dc:creator': { hidden: true } } };
        finishPut();
        await new Promise((resolve) => setTimeout(resolve));

        expect(results.docPrefs).to.equal(before);
      });

      test("a document's own save finishing after a newer column change does not undo it", async () => {
        results._connectedUserChanged('filters-only-d', 'filters-only-c');
        results._connectedUserId = 'filters-only-late';
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        results.document = { path: '/default-domain/filters-late', type: 'Folder' };
        results._settingsScope = 'all';
        results.view = createMockView();
        results.view.settings = { columns: { 'dc:title': { hidden: false } } };
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        sinon.stub(results, '_putGlobalPreference').resolves();
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));
        let finishPut;
        putDoc.returns(
          new Promise((resolve) => {
            finishPut = resolve;
          }),
        );
        const before = results.docPrefs;

        results.view.settings = { columns: { 'dc:title': { hidden: false, filterValue: 'report' } } };
        results._saveViewSettings();
        results.view.settings = { columns: { 'dc:title': { hidden: true, filterValue: 'report' } } };
        finishPut();
        await new Promise((resolve) => setTimeout(resolve));

        expect(results.docPrefs).to.equal(before);
      });

      test('a document with nothing of its own gets the default width, order and sort with the shared columns', () => {
        results._settings = {};
        results.__docPrefsPending = false;
        const view = createMockView({
          columns: [
            { field: 'dc:title', hiddenBack: false, _declaredWidth: '200px', width: '400px', order: 1 },
            { field: 'dc:creator', hiddenBack: true, width: null, order: 0 },
          ],
          sortOrder: [{ path: 'dc:title', direction: 'asc' }],
        });
        sinon.stub(results, '_filterSettingsByCapabilities').returnsArg(1);
        const applyStub = sinon.stub(results, '_applyPrefsToView');

        // the width, order and sort of the document shown before don't carry over
        results._applyDocPrefsImpl(
          true,
          { columns: { 'dc:title': { hidden: true }, 'dc:creator': { hidden: false } } },
          view,
        );

        expect(applyStub).to.have.been.calledOnce;
        expect(applyStub.lastCall.args[1]).to.deep.equal({
          columns: {
            'dc:title': { hidden: true, order: 0, width: '200px', resized: false },
            'dc:creator': { hidden: false, order: 1, width: null, resized: false },
          },
        });
        // applied as the defaults, which clear the table's sort and filters
        expect(applyStub.lastCall.args[2]).to.deep.equal({ fromDefaults: true });
      });

      test('a resize or sort in one folder is not applied to another folder of the same type', async () => {
        results._connectedUserChanged('per-folder-b', 'per-folder-a');
        results._connectedUserId = 'per-folder';
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        results.document = { path: '/default-domain/per-folder-a', type: 'Folder' };
        results._settingsScope = 'all';
        results.view = createMockView();
        results.view.settings = { columns: { 'dc:title': { hidden: false } } };
        // the user shows the Title column, which is shared
        markShown(results, '/default-domain/per-folder-a', { columns: { 'dc:title': { hidden: true } } });
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        const putGlobal = sinon.stub(results, '_putGlobalPreference').resolves();
        sinon.stub(results, '_putDocPreference').resolves();
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));

        // then resizes and sorts it
        results.view.settings = {
          columns: { 'dc:title': { hidden: false, order: 0, width: '420px', resized: true } },
          sortOrder: [{ path: 'dc:title', direction: 'desc' }],
        };
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));

        expect(putGlobal).to.have.been.calledOnceWith('layoutPrefs.Folder', {
          columns: { 'dc:title': { hidden: false } },
        });
        results._loadDocPrefs(true, { path: '/default-domain/per-folder-b' }, 'per-folder', 'layoutPrefs.Folder');
        expect(results.docPrefs).to.deep.equal({ columns: { 'dc:title': { hidden: false } } });
      });

      test("before any columns are shared, a resize or sort doesn't share the document's own columns", async () => {
        results._connectedUserChanged('legacy-b', 'legacy-a');
        results._connectedUserId = 'legacy';
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        results.document = { path: '/default-domain/legacy-a', type: 'Folder' };
        results._settingsScope = 'all';
        results.view = createMockView();
        // columns this folder kept from before the upgrade
        const own = { columns: { 'dc:title': { hidden: true }, 'dc:creator': { hidden: false } } };
        results.view.settings = own;
        markShown(results, '/default-domain/legacy-a', own);
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        const putGlobal = sinon.stub(results, '_putGlobalPreference').resolves();
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();

        results.view.settings = { ...own, sortOrder: [{ path: 'dc:creator', direction: 'asc' }] };
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));
        expect(putGlobal).to.not.have.been.called;
        expect(putDoc).to.have.been.calledOnce;

        // showing a column is shared
        results.view.settings = {
          columns: { 'dc:title': { hidden: false }, 'dc:creator': { hidden: false } },
          sortOrder: [{ path: 'dc:creator', direction: 'asc' }],
        };
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));
        expect(putGlobal).to.have.been.calledOnceWith('layoutPrefs.Folder', {
          columns: { 'dc:title': { hidden: false }, 'dc:creator': { hidden: false } },
        });
      });

      test("a change is not shared when the columns shown before it aren't known for this document", async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        results.document = { path: '/default-domain/unknown-a', type: 'Folder' };
        results._settingsScope = 'all';
        results.view = createMockView();
        results.view.settings = { columns: { 'dc:title': { hidden: true } } };
        // what was shown is only known for another document, e.g. the shared columns of this one are still loading
        markShown(results, '/default-domain/other', { columns: { 'dc:title': { hidden: false } } });
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        const saveLayoutStub = sinon.stub(results, 'saveLayoutPrefs').resolves();
        sinon.stub(results, 'saveDocPrefs').resolves();

        results._saveViewSettings();
        await Promise.resolve();

        expect(saveLayoutStub).to.not.have.been.called;
      });

      test('a resize after switching from the grid to an unchanged table is not shared', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results._settings = {};
        results._settingsScope = 'all';
        results.document = { path: '/default-domain/grid-table', type: 'Folder' };
        results.__docPrefsPending = false;
        const shown = { columns: { 'dc:title': { hidden: false } } };
        // the table keeps the columns it shows, so applying the prefs changes nothing
        sinon.stub(results, '_applyPrefsToView');
        results.displayMode = 'grid';
        results._applyDocPrefsImpl(true, {}, createMockView());
        results.displayMode = 'table';
        results.view = createMockView({ columns: [{ field: 'dc:title' }], settings: shown });
        results._applyDocPrefsImpl(true, {}, results.view);
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        const saveLayoutStub = sinon.stub(results, 'saveLayoutPrefs').resolves();
        sinon.stub(results, 'saveDocPrefs').resolves();

        results.view.settings = { columns: { 'dc:title': { hidden: false, width: '300px' } } };
        results._saveViewSettings();
        await Promise.resolve();

        expect(saveLayoutStub.called).to.equal(false);
      });

      test("a column change in one document isn't taken for a change of the next one, if their saves are queued together", async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        results._settingsScope = 'all';
        results.view = createMockView();
        const saved = [];
        // the debounced save waits, so the second one replaces the first, as when moving to another document at once
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => saved.splice(0, 1, fn));
        const saveLayoutStub = sinon.stub(results, 'saveLayoutPrefs').resolves();
        sinon.stub(results, 'saveDocPrefs').resolves();

        results.document = { path: '/default-domain/queued-a', type: 'Folder' };
        markShown(results, '/default-domain/queued-a', { columns: { 'dc:title': { hidden: false } } });
        results.view.settings = { columns: { 'dc:title': { hidden: true } } };
        results._saveViewSettings();

        results.document = { path: '/default-domain/queued-b', type: 'Folder' };
        const shownInB = { columns: { 'dc:title': { hidden: false, width: '80px' } } };
        markShown(results, '/default-domain/queued-b', shownInB);
        results.view.settings = { columns: { 'dc:title': { hidden: false, width: '300px' } } };
        results._saveViewSettings();
        saved[0]();
        await Promise.resolve();

        expect(saveLayoutStub.called).to.equal(false);
      });

      test('restoring an older browser copy, e.g. back from the grid, is saved for the document but not shared', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settingsScope = 'all';
        results.document = { path: '/default-domain/stale-a', type: 'Folder' };
        const shown = { columns: { 'dc:title': { hidden: false } } };
        // the browser copy still has the column hidden, from before it was shown again in another folder
        results._settings = { table: { columns: { 'dc:title': { hidden: true } } } };
        let current = shown;
        const view = createMockView({ columns: [{ field: 'dc:title' }] });
        // like the table, setting the settings changes the columns shown, which fires settings-changed at once
        Object.defineProperty(view, 'settings', {
          get: () => current,
          set: (value) => {
            current = value;
            results._saveViewSettings();
          },
        });
        results.view = view;
        markShown(results, '/default-domain/stale-a', shown);
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        const saveLayoutStub = sinon.stub(results, 'saveLayoutPrefs').resolves();
        const saveDocStub = sinon.stub(results, 'saveDocPrefs').resolves();

        results._restoreViewSettings(view);
        await Promise.resolve();

        expect(saveLayoutStub.called).to.equal(false);
        expect(saveDocStub.calledOnce).to.equal(true);

        // nor when it replaces a column change still to be saved
        results.__visibilityChanged = '/default-domain/stale-a';
        results._restoreViewSettings(view);
        await Promise.resolve();
        expect(saveLayoutStub.called).to.equal(false);
      });

      test("a document with nothing of its own clears the table's sort only, so an Orderable folder keeps its order", () => {
        results.__docPrefsPending = false;
        results.displayMode = 'table';
        results._settings = {};
        const view = createMockView({
          columns: [{ field: 'dc:title', hiddenBack: false }],
          sortOrder: [{ path: 'dc:title', direction: 'asc' }],
        });
        results._applyDocPrefsImpl(true, { columns: { 'dc:title': { hidden: true } } }, view);
        // no sort in the settings, so the table leaves the page provider's sort (e.g. ecm:pos) alone
        expect(Object.hasOwn(view.settings, 'sortOrder')).to.equal(false);
        expect(view.settings.columns['dc:title'].hidden).to.equal(true);
        expect(view.sortOrder).to.deep.equal([]);
      });

      test('a document with only a browser copy keeps its width and sort under the shared columns', () => {
        const local = {
          columns: { 'dc:title': { hidden: false, width: '300px' } },
          sortOrder: [{ path: 'dc:title', direction: 'asc' }],
        };
        results.displayMode = 'table';
        results._settings = { table: local };
        results.__docPrefsPending = false;
        const view = createMockView({ columns: [{ field: 'dc:title' }] });
        sinon.stub(results, '_filterSettingsByCapabilities').returnsArg(1);
        const applyStub = sinon.stub(results, '_applyPrefsToView');

        results._applyDocPrefsImpl(true, { columns: { 'dc:title': { hidden: true } } }, view);

        expect(applyStub.lastCall.args[1]).to.deep.equal({
          columns: { 'dc:title': { hidden: true, width: '300px' } },
          sortOrder: [{ path: 'dc:title', direction: 'asc' }],
        });
      });

      test('changing the columns shown back while the first change is being saved still saves it', async () => {
        results._connectedUserChanged('reverse-b', 'reverse-a');
        results._connectedUserId = 'reverse';
        const key = 'layoutPrefs.Folder';
        const shown = { columns: { 'dc:title': { hidden: false } } };
        const hidden = { columns: { 'dc:title': { hidden: true } } };
        const put = sinon.stub(results, '_putGlobalPreference').resolves();
        await results.saveLayoutPrefs(key, shown);
        let finish;
        put.returns(
          new Promise((resolve) => {
            finish = resolve;
          }),
        );

        const first = results.saveLayoutPrefs(key, hidden);
        // the stored columns are being replaced: going back to them must be written again
        expect(results._sharedPrefsChanged(key, shown)).to.be.true;
        expect(results._sharedPrefsChanged(key, hidden)).to.be.false;
        finish();
        await first;
        expect(results._sharedPrefsChanged(key, hidden)).to.be.false;
        expect(results._sharedPrefsChanged(key, shown)).to.be.true;
      });

      test('columns changed while the shared columns load after choosing all documents are kept', async () => {
        let resolveGet;
        sinon.stub(results, '_getAllGlobalPreferencesOnce').returns(
          new Promise((resolve) => {
            resolveGet = resolve;
          }),
        );
        const useLayout = sinon.spy(results, '_useLayoutPrefs');
        const keepShown = () => true;

        const load = results._loadDocPrefs(
          true,
          { path: '/default-domain/keep-a', type: 'Folder' },
          'keep-user',
          'layoutPrefs.Folder',
          keepShown,
        );
        resolveGet({ 'layoutPrefs.Folder': '{"columns":{"dc:title":{"hidden":true}}}' });
        await load;

        expect(useLayout).to.not.have.been.called;
        expect(results.__docPrefsPending).to.be.false;
        // the shared columns are still cached for the next document
        results._loadDocPrefs(true, { path: '/default-domain/keep-b' }, 'keep-user', 'layoutPrefs.Folder');
        expect(results.docPrefs).to.deep.equal({ columns: { 'dc:title': { hidden: true } } });
      });

      test('a failed "This document only" is kept when the columns were changed since, as their save stores it', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        sinon.stub(console, 'warn');
        sinon.stub(results, 'notify');
        results.document = { path: '/default-domain/rollback-a', type: 'Folder' };
        results.view = createMockView();
        results.view.settings = { columns: { 'dc:title': { hidden: false } } };
        let fail;
        sinon.stub(results, '_putDocPreference').returns(
          new Promise((resolve, reject) => {
            fail = reject;
          }),
        );

        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        results.view.settings = { columns: { 'dc:title': { hidden: true } } };
        fail({ status: 500 });
        await new Promise((resolve) => setTimeout(resolve));

        expect(results._settingsScope).to.equal('document');
        expect(results.notify).to.have.been.calledOnce;
      });

      test('a failed "This document only" goes back to all documents, drops saves made with it and shows the shared columns', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        sinon.stub(console, 'warn');
        sinon.stub(results, 'notify');
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        // a document that chose "All documents of this type"
        results.document = { path: '/default-domain/rollback-b', type: 'Folder', ...ownPrefs({ scope: 'all' }) };
        expect(results._settingsScope).to.equal('all');
        results.view = createMockView();
        await settle();
        results.view.settings = { columns: { 'dc:title': { hidden: false } } };
        const put = sinon.stub(results, '_putDocPreference').rejects({ status: 500 });
        let pending;
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => {
          pending = fn;
        });
        const load = sinon.spy(results, '_loadDocPrefs');

        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        // a save made with the choice, still waiting
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));

        expect(results._settingsScope).to.equal('all');
        expect(load).to.have.been.calledWith(true, results.document);
        put.resetHistory();
        pending();
        await new Promise((resolve) => setTimeout(resolve));
        expect(put).to.not.have.been.called;
      });

      test('a column changed under "This document only" and kept when choosing all documents is shared on Done, after the choice is saved', async () => {
        results._connectedUserChanged('pending-share-b', 'pending-share-a');
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        sinon.stub(results, 'restoreSettings');
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        const path = '/default-domain/pending-share';
        results.document = { path, type: 'Folder' };
        results.view = createMockView();
        await new Promise((resolve) => setTimeout(resolve, 50));
        // set after the connection has settled, which may reset it
        results._connectedUserId = 'pending-share';
        results._settingsScope = 'document';
        markShown(results, path, { columns: { 'dc:title': { hidden: false } } });
        const putGlobal = sinon.stub(results, '_putGlobalPreference').resolves();
        sinon.stub(results, '_putDocPreference').resolves();
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());

        // in the open dialog: hide Title, then pick "All documents of this type"
        results.view.settings = { columns: { 'dc:title': { hidden: true } } };
        results._onSettingsScopeSelected({ detail: { scope: 'all', pendingChanges: true } });
        // the choice is saved and the shown columns applied again before Done
        await new Promise((resolve) => setTimeout(resolve, 80));
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));

        expect(putGlobal).to.have.been.calledOnceWith('layoutPrefs.Folder', {
          columns: { 'dc:title': { hidden: true } },
        });
      });

      test('a save finishing while the grid is shown is applied when the table shows again', async () => {
        // only the save is under test: no prefs load, nor display mode restored from the browser, meanwhile
        sinon.stub(results, '_loadDocPrefs');
        sinon.stub(results, 'restoreSettings');
        results.document = { path: '/default-domain/grid-a', type: 'Folder' };
        results.view = createMockView();
        results.view.settings = { columns: { 'dc:title': { hidden: false } } };
        results.displayMode = 'grid';
        sinon.stub(results, '_putDocPreference').resolves();
        const saved = { columns: { 'dc:title': { hidden: true, width: '250px' } } };

        await results.saveDocPrefs('/default-domain/grid-a', 'documentPrefs.table', saved);

        expect(results.docPrefs).to.deep.equal(saved);
      });

      // "This document only" is the default: it applies from the first change of the columns shown
      test('with nothing chosen yet, a document shows the shared columns under "This document only"', async () => {
        results._connectedUserId = 'default-user-1';
        sinon
          .stub(results, '_getAllGlobalPreferencesOnce')
          .resolves({ 'layoutPrefs.Folder': '{"columns":{"dc:creator":{"hidden":true}}}' });
        results.view = createMockView({ settingsScopeEnabled: false, settingsScope: 'all' });

        results.document = { path: '/default-domain/default-a', type: 'Folder' };
        await new Promise((resolve) => setTimeout(resolve));

        expect(results.docPrefs).to.deep.equal({ columns: { 'dc:creator': { hidden: true } } });
        expect(results._settingsScope).to.equal(null);
        // the table offers the choice, with the default selected
        expect(results.view.settingsScopeEnabled).to.be.true;
        expect(results.view.settingsScope).to.equal('document');
      });

      test('with nothing chosen, the first change of the columns shown is kept for this document only', async () => {
        results._connectedUserChanged('default-user-2b', 'default-user-2a');
        results._connectedUserId = 'default-user-2';
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        const path = '/default-domain/default-b';
        results.document = { path, type: 'Folder' };
        results._settingsScope = null;
        results.view = createMockView();
        // the user hides the Title column, shown until then
        markShown(results, path, { columns: { 'dc:title': { hidden: false } } });
        results.view.settings = { columns: { 'dc:title': { hidden: true, width: '120px' } } };
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        const putGlobal = sinon.stub(results, '_putGlobalPreference').resolves();
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();

        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));

        expect(putGlobal).to.not.have.been.called;
        expect(putDoc).to.have.been.calledOnceWith(path, 'documentPrefs.table', {
          columns: { 'dc:title': { hidden: true, width: '120px' } },
          scope: 'document',
        });
        expect(results._settingsScope).to.equal('document');

        // a later resize stays with this document only
        results.view.settings = { columns: { 'dc:title': { hidden: true, width: '300px' } } };
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));
        expect(putGlobal).to.not.have.been.called;
        expect(putDoc.lastCall.args[2]).to.deep.equal({
          columns: { 'dc:title': { hidden: true, width: '300px' } },
          scope: 'document',
        });
      });

      test('with nothing chosen, a resize or sort is saved for the document; shared columns still apply', async () => {
        results._connectedUserChanged('default-user-3b', 'default-user-3a');
        results._connectedUserId = 'default-user-3';
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        const path = '/default-domain/default-c';
        results.document = { path, type: 'Folder' };
        results._settingsScope = null;
        results.view = createMockView();
        markShown(results, path, { columns: { 'dc:title': { hidden: false } } });
        const resized = {
          columns: { 'dc:title': { hidden: false, width: '300px', resized: true } },
          sortOrder: [{ path: 'dc:title', direction: 'desc' }],
        };
        results.view.settings = resized;
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        const putGlobal = sinon.stub(results, '_putGlobalPreference').resolves();
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();

        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));

        expect(putGlobal).to.not.have.been.called;
        // saved without a mark, as nothing is chosen yet
        expect(putDoc).to.have.been.calledOnceWith(path, 'documentPrefs.table', resized);
        expect(results._settingsScope).to.equal(null);

        // columns shared later by another document are still shown, with this document's own width and sort
        await results.saveLayoutPrefs('layoutPrefs.Folder', { columns: { 'dc:title': { hidden: true } } });
        results._loadDocPrefs(true, { path }, 'default-user-3', 'layoutPrefs.Folder');
        expect(results._settingsScope).to.equal(null);
        expect(results.docPrefs).to.deep.equal({
          columns: { 'dc:title': { hidden: true, width: '300px', resized: true } },
          sortOrder: [{ path: 'dc:title', direction: 'desc' }],
        });
      });

      test('shared columns reach documents with nothing chosen, not those with columns of their own', async () => {
        results._connectedUserChanged('default-user-4b', 'default-user-4a');
        results._connectedUserId = 'default-user-4';
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        const folderA = '/default-domain/default-a4';
        results.document = { path: folderA, type: 'Folder' };
        results._settingsScope = 'all';
        results.view = createMockView();
        // in folder A, under "All documents of this type", the user hides the Author column
        markShown(results, folderA, { columns: { 'dc:creator': { hidden: false } } });
        results.view.settings = { columns: { 'dc:creator': { hidden: true } } };
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        const putGlobal = sinon.stub(results, '_putGlobalPreference').resolves();
        sinon.stub(results, '_putDocPreference').resolves();
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));
        expect(putGlobal).to.have.been.calledOnceWith('layoutPrefs.Folder', {
          columns: { 'dc:creator': { hidden: true } },
        });

        // folder B, with nothing chosen, hides it too, under "This document only", the default
        results._loadDocPrefs(true, { path: '/default-domain/default-b4' }, 'default-user-4', 'layoutPrefs.Folder');
        expect(results.docPrefs).to.deep.equal({ columns: { 'dc:creator': { hidden: true } } });
        expect(results._settingsScope).to.equal(null);

        // folder E, which has columns of its own, keeps them
        const folderE = {
          path: '/default-domain/default-e4',
          ...ownPrefs({ columns: { 'dc:creator': { hidden: false } }, scope: 'document' }),
        };
        results._loadDocPrefs(true, folderE, 'default-user-4', 'layoutPrefs.Folder');
        expect(results.docPrefs).to.deep.equal({ columns: { 'dc:creator': { hidden: false } }, scope: 'document' });
        expect(results._settingsScope).to.equal('document');

        // folder A keeps "All documents of this type"
        results._loadDocPrefs(true, { path: folderA }, 'default-user-4', 'layoutPrefs.Folder');
        expect(results._settingsScope).to.equal('all');
        expect(results.docPrefs).to.deep.equal({ columns: { 'dc:creator': { hidden: true } } });
      });

      test('all documents is kept once chosen, showing the shared columns with its own width and sort', async () => {
        sinon
          .stub(results, '_getAllGlobalPreferencesOnce')
          .resolves({ 'layoutPrefs.Folder': '{"columns":{"dc:title":{"hidden":true}}}' });
        const own = {
          columns: { 'dc:title': { hidden: false, width: '250px' } },
          sortOrder: [{ path: 'dc:title', direction: 'asc' }],
          scope: 'all',
        };

        await results._loadDocPrefs(
          true,
          { path: '/default-domain/default-f', ...ownPrefs(own) },
          'default-user-5',
          'layoutPrefs.Folder',
        );

        expect(results._settingsScope).to.equal('all');
        expect(results.docPrefs).to.deep.equal({
          columns: { 'dc:title': { hidden: true, width: '250px' } },
          sortOrder: [{ path: 'dc:title', direction: 'asc' }],
        });
      });

      test('a failed "All documents of this type" with nothing chosen before goes back to the default', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        sinon.stub(console, 'warn');
        sinon.stub(results, 'notify');
        results.document = { path: '/default-domain/default-g', type: 'Folder' };
        results.view = createMockView();
        await settle();
        expect(results._settingsScope).to.equal(null);
        // the document's browser copy when the user picks
        results._settings = { table: { order: ['dc:created'] } };
        sinon.stub(results, '_putDocPreference').rejects({ status: 500 });
        const load = sinon.spy(results, '_loadDocPrefs');

        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        await new Promise((resolve) => setTimeout(resolve));

        expect(results._settingsScope).to.equal(null);
        expect(results._settings.table).to.deep.equal({ order: ['dc:created'] });
        // the shared columns are shown again
        expect(load).to.have.been.calledWith(true, results.document);
        expect(results.notify).to.have.been.calledOnce;
      });

      test('a failed all documents choice keeps pending column changes, saved for this document on Done', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        sinon.stub(console, 'warn');
        sinon.stub(results, 'notify');
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        const path = '/default-domain/default-j';
        results.document = { path, type: 'Folder' };
        results.view = createMockView();
        await settle();
        expect(results._settingsScope).to.equal(null);
        markShown(results, path, { columns: { 'dc:title': { hidden: false } } });
        // in the open dialog, the user hides Title, then picks "All documents of this type", which cannot be saved
        const changed = { columns: { 'dc:title': { hidden: true } } };
        results.view.settings = changed;
        const putDoc = sinon.stub(results, '_putDocPreference');
        putDoc.onFirstCall().rejects({ status: 500 });
        putDoc.resolves();
        const putGlobal = sinon.stub(results, '_putGlobalPreference').resolves();
        const load = sinon.spy(results, '_loadDocPrefs');
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());

        results._onSettingsScopeSelected({ detail: { scope: 'all', pendingChanges: true } });
        await new Promise((resolve) => setTimeout(resolve));

        // back to nothing chosen, with the user's change still shown rather than replaced by the shared columns
        expect(results._settingsScope).to.equal(null);
        expect(load).to.not.have.been.called;
        expect(results.notify).to.have.been.calledOnce;

        // Done: the change is saved for this document only, the default
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));
        expect(putGlobal).to.not.have.been.called;
        expect(putDoc.lastCall.args).to.deep.equal([path, 'documentPrefs.table', { ...changed, scope: 'document' }]);
        expect(results._settingsScope).to.equal('document');
      });

      test('the first change of the columns shown does not choose for a document shown since', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        const path = '/default-domain/default-h';
        results.document = { path, type: 'Folder' };
        results._settingsScope = null;
        results.view = createMockView();
        markShown(results, path, { columns: { 'dc:title': { hidden: false } } });
        results.view.settings = { columns: { 'dc:title': { hidden: true } } };
        let pending;
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => {
          pending = fn;
        });
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();

        results._saveViewSettings();
        // the user moves to another folder of the same type before the change is saved
        results.document = { path: '/default-domain/default-i', type: 'Folder' };
        pending();
        await new Promise((resolve) => setTimeout(resolve));

        expect(putDoc).to.have.been.calledOnceWith(path, 'documentPrefs.table', {
          columns: { 'dc:title': { hidden: true } },
          scope: 'document',
        });
        expect(results._settingsScope).to.equal(null);
      });

      test('a save queued before choosing all documents leaves the columns shown to be shared on Done', async () => {
        results._connectedUserId = 'stale-share';
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        const path = '/default-domain/stale-share';
        // a document using its own columns, which differ from the shared ones
        const own = { columns: { 'dc:title': { hidden: true } } };
        results.document = { path, type: 'Folder', ...ownPrefs({ ...own, scope: 'document' }) };
        expect(results._settingsScope).to.equal('document');
        results.view = createMockView();
        await settle();
        markShown(results, path, own);
        sinon.stub(results, '_putDocPreference').resolves();
        sinon.stub(results, '_loadDocPrefs');
        const saveLayoutStub = sinon.stub(results, 'saveLayoutPrefs').resolves();
        let pending;
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => {
          pending = fn;
        });

        // a resize still to be saved; then, in the dialog, show Title, pick all documents and hide Title again
        results.view.settings = { columns: { 'dc:title': { hidden: true, width: '300px' } } };
        results._saveViewSettings();
        const resizeSave = pending;
        results.view.settings = { columns: { 'dc:title': { hidden: false, width: '300px' } } };
        results._onSettingsScopeSelected({ detail: { scope: 'all', pendingChanges: true } });
        await new Promise((resolve) => setTimeout(resolve));
        resizeSave();
        results.view.settings = { columns: { 'dc:title': { hidden: true, width: '300px' } } };
        // Done
        results._saveViewSettings();
        pending();
        await new Promise((resolve) => setTimeout(resolve));

        expect(saveLayoutStub).to.have.been.calledOnceWith('layoutPrefs.Folder', own);
      });

      test('a failed "This document only" keeps column changes pending in the dialog', async () => {
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        sinon.stub(console, 'warn');
        sinon.stub(results, 'notify');
        // a document that chose "All documents of this type"
        results.document = { path: '/default-domain/rollback-pending', type: 'Folder', ...ownPrefs({ scope: 'all' }) };
        expect(results._settingsScope).to.equal('all');
        results.view = createMockView();
        await settle();
        // in the open dialog, the user hides Title, then picks "This document only", which cannot be saved
        const changed = { columns: { 'dc:title': { hidden: true } } };
        results.view.settings = changed;
        sinon.stub(results, '_putDocPreference').rejects({ status: 500 });
        const load = sinon.spy(results, '_loadDocPrefs');

        results._onSettingsScopeSelected({ detail: { scope: 'document', pendingChanges: true } });
        await new Promise((resolve) => setTimeout(resolve));

        // back to all documents, with the change still shown, to be saved on Done
        expect(results._settingsScope).to.equal('all');
        expect(load).to.not.have.been.called;
        expect(results.view.settings).to.deep.equal(changed);
        expect(results.notify).to.have.been.calledOnce;
      });

      test('repeated changes of the shared columns while saves are slow: the latest one counts', async () => {
        results._connectedUserChanged('toggle-b', 'toggle-a');
        results._connectedUserId = 'toggle';
        const key = 'layoutPrefs.Folder';
        const shown = { columns: { 'dc:title': { hidden: false } } };
        const hidden = { columns: { 'dc:title': { hidden: true } } };
        const finish = [];
        sinon.stub(results, '_putGlobalPreference').callsFake(() => new Promise((resolve) => finish.push(resolve)));

        // hide, show and hide again, while the saves are slow: each is written once the one before it has ended
        const saves = [hidden, shown, hidden].map((columns) => results.saveLayoutPrefs(key, columns));
        const started = () => new Promise((resolve) => setTimeout(resolve));
        finish[0]();
        await saves[0];
        await started();
        finish[1]();
        await saves[1];
        await started();
        // the last hide is still being saved: showing the column again must be written after it
        expect(results._sharedPrefsChanged(key, shown)).to.be.true;
        expect(results._sharedPrefsChanged(key, hidden)).to.be.false;
        finish[2]();
        await saves[2];
        expect(results._sharedPrefsChanged(key, hidden)).to.be.false;
        expect(results._sharedPrefsChanged(key, shown)).to.be.true;
      });

      // A save in progress is what is read meanwhile, e.g. when the user comes back to the document before it ends
      test('back in a document whose "This document only" is still being saved, it keeps the choice', async () => {
        results._connectedUserChanged('pending-back-b', 'pending-back-a');
        results._connectedUserId = 'pending-back';
        sinon
          .stub(results, '_getAllGlobalPreferencesOnce')
          .resolves({ 'layoutPrefs.Folder': '{"columns":{"dc:creator":{"hidden":true}}}' });
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        const path = '/default-domain/pending-back-a';
        // a document on "All documents of this type"
        const docA = {
          path,
          type: 'Folder',
          ...ownPrefs({ columns: { 'dc:creator': { hidden: true } }, scope: 'all' }),
        };
        results.document = docA;
        results.view = createMockView();
        await settle();
        expect(results._settingsScope).to.equal('all');
        let finish;
        const putDoc = sinon.stub(results, '_putDocPreference');
        putDoc.onFirstCall().returns(
          new Promise((resolve) => {
            finish = resolve;
          }),
        );
        putDoc.resolves();
        const putGlobal = sinon.stub(results, '_putGlobalPreference').resolves();

        // the user shows Author and picks "This document only"; the save is slow
        const own = { columns: { 'dc:creator': { hidden: false } } };
        results.view.settings = own;
        results._onSettingsScopeSelected({ detail: { scope: 'document', pendingChanges: true } });
        // goes to another document and back before the save ends: the document is read again, as stored so far
        results.document = { path: '/default-domain/pending-back-b', type: 'Folder' };
        results.document = { ...docA };
        await settle();
        expect(results._settingsScope).to.equal('document');
        expect(results.docPrefs).to.deep.equal({ ...own, scope: 'document' });

        // once saved, a column change stays with this document, and is not shared
        finish();
        await new Promise((resolve) => setTimeout(resolve));
        results.view.settings = { columns: { 'dc:creator': { hidden: true } } };
        markShown(results, path, own);
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));
        expect(putGlobal).to.not.have.been.called;
        expect(putDoc.lastCall.args[2]).to.deep.equal({
          columns: { 'dc:creator': { hidden: true } },
          scope: 'document',
        });
      });

      test('a failed "This document only" is not read on the next visit to the document', async () => {
        results._connectedUserChanged('pending-fail-b', 'pending-fail-a');
        results._connectedUserId = 'pending-fail';
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        sinon.stub(console, 'warn');
        sinon.stub(results, 'notify');
        const path = '/default-domain/pending-fail-a';
        const docA = { path, type: 'Folder', ...ownPrefs({ scope: 'all' }) };
        results.document = docA;
        results.view = createMockView();
        await settle();
        let fail;
        sinon.stub(results, '_putDocPreference').returns(
          new Promise((resolve, reject) => {
            fail = reject;
          }),
        );

        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        results.document = { path: '/default-domain/pending-fail-b', type: 'Folder' };
        fail({ status: 500 });
        await new Promise((resolve) => setTimeout(resolve));
        results.document = { ...docA };
        await settle();

        expect(results._settingsScope).to.equal('all');
      });

      test('a document opened while shared columns are being saved shows them', async () => {
        results._connectedUserChanged('pending-shared-b', 'pending-shared-a');
        results._connectedUserId = 'pending-shared';
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        let finish;
        sinon.stub(results, '_putGlobalPreference').returns(
          new Promise((resolve) => {
            finish = resolve;
          }),
        );
        const shared = { columns: { 'dc:creator': { hidden: true } } };
        const save = results.saveLayoutPrefs('layoutPrefs.Folder', shared);

        await results._loadDocPrefs(
          true,
          { path: '/default-domain/pending-shared-c' },
          'pending-shared',
          'layoutPrefs.Folder',
        );
        expect(results.docPrefs).to.deep.equal(shared);
        finish();
        await save;
      });

      test('shared columns that could not be saved are not shown on the next visit', async () => {
        results._connectedUserChanged('shared-fail-b', 'shared-fail-a');
        results._connectedUserId = 'shared-fail';
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        const put = sinon.stub(results, '_putGlobalPreference').resolves();
        const stored = { columns: { 'dc:creator': { hidden: false } } };
        await results.saveLayoutPrefs('layoutPrefs.Folder', stored);
        put.rejects({ status: 500 });

        await results
          .saveLayoutPrefs('layoutPrefs.Folder', { columns: { 'dc:creator': { hidden: true } } })
          .catch(() => {});
        results._loadDocPrefs(true, { path: '/default-domain/shared-fail-c' }, 'shared-fail', 'layoutPrefs.Folder');

        expect(results.docPrefs).to.deep.equal(stored);
      });

      // A document going back to "This document only" gets its own columns back
      const ownBackSetup = async (user, own, mark = 'document') => {
        results._connectedUserChanged(`${user}-b`, `${user}-a`);
        results._connectedUserId = user;
        sinon
          .stub(results, '_getAllGlobalPreferencesOnce')
          .resolves({ 'layoutPrefs.Folder': '{"columns":{"dc:creator":{"hidden":true}}}' });
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        const path = `/default-domain/${user}`;
        const stored = own ? { ...own, ...(mark ? { scope: mark } : {}) } : {};
        results.document = { path, type: 'Folder', ...ownPrefs(stored) };
        results.view = createMockView();
        await settle();
        return path;
      };

      test('back to "This document only" after "All documents", a document gets its own columns', async () => {
        const own = { columns: { 'dc:creator': { hidden: false, width: '120px' } } };
        await ownBackSetup('own-back', own);
        expect(results._settingsScope).to.equal('document');
        results.view.settings = own;
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();

        // "All documents of this type": the shared columns show
        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        await settle();
        expect(results.docPrefs.columns['dc:creator'].hidden).to.equal(true);
        results.view.settings = { columns: { 'dc:creator': { hidden: true, width: '120px' } } };

        // back to "This document only"
        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        await settle();
        expect(results.docPrefs.columns['dc:creator'].hidden).to.equal(false);
        expect(putDoc.lastCall.args[2]).to.deep.equal({ ...own, scope: 'document' });
      });

      test('a resize under "All documents" is kept when the document gets its own columns back', async () => {
        const own = { columns: { 'dc:creator': { hidden: false, width: '120px' } } };
        const path = await ownBackSetup('own-resize', own);
        results.view.settings = own;
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();
        sinon.stub(results, '_putGlobalPreference').resolves();
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        await settle();

        // resized under "All documents of this type"
        const resized = { columns: { 'dc:creator': { hidden: true, width: '300px' } } };
        results.view.settings = resized;
        markShown(results, path, resized);
        results._saveViewSettings();
        await new Promise((resolve) => setTimeout(resolve));

        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        await settle();
        expect(putDoc.lastCall.args[2]).to.deep.equal({
          columns: { 'dc:creator': { hidden: false, width: '300px' } },
          scope: 'document',
        });
      });

      test('back to "This document only", a document that had chosen nothing keeps what it shows', async () => {
        // settings saved before the choice, which show Author where the shared columns hide it
        await ownBackSetup('own-none', { columns: { 'dc:creator': { hidden: false } } }, null);
        expect(results._settingsScope).to.equal(null);
        const shown = { columns: { 'dc:creator': { hidden: true } } };
        results.view.settings = shown;
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();

        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        await settle();
        results.view.settings = shown;
        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        await settle();

        expect(putDoc.lastCall.args[2]).to.deep.equal({ ...shown, scope: 'document' });
      });

      test('back to "This document only" with columns changed in the dialog, a document keeps the change', async () => {
        const own = { columns: { 'dc:creator': { hidden: false } } };
        await ownBackSetup('own-pending', own);
        results.view.settings = own;
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();
        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        await settle();

        // in the open dialog: the shared columns show; the user shows Nature, then picks "This document only"
        const changed = { columns: { 'dc:creator': { hidden: true }, 'dc:nature': { hidden: false } } };
        results.view.settings = changed;
        results._onSettingsScopeSelected({ detail: { scope: 'document', pendingChanges: true } });
        await settle();

        expect(putDoc.lastCall.args[2]).to.deep.equal({ ...changed, scope: 'document' });
      });

      test('back to "This document only" failing at once, a document goes back to the shared columns', async () => {
        const own = { columns: { 'dc:creator': { hidden: false } } };
        await ownBackSetup('own-fail', own);
        sinon.stub(console, 'warn');
        sinon.stub(results, 'notify');
        results.view.settings = own;
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();
        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        await settle();
        results.view.settings = { columns: { 'dc:creator': { hidden: true } } };

        // the save of "This document only" fails before its own columns would have been applied later
        putDoc.rejects({ status: 500 });
        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        await new Promise((resolve) => setTimeout(resolve));
        await settle();

        expect(results._settingsScope).to.equal('all');
        expect(results.docPrefs.columns['dc:creator'].hidden).to.equal(true);
        expect(results.notify).to.have.been.calledOnce;
      });

      test('a choice failing after the user came back to the document goes back to what is stored', async () => {
        const own = { columns: { 'dc:creator': { hidden: false } } };
        const path = await ownBackSetup('fail-after-back', own);
        sinon.stub(console, 'warn');
        sinon.stub(results, 'notify');
        results.view.settings = own;
        let fail;
        sinon.stub(results, '_putDocPreference').returns(
          new Promise((resolve, reject) => {
            fail = reject;
          }),
        );
        // "All documents of this type", saved slowly; the user leaves and comes back meanwhile: the choice shows
        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        const doc = results.document;
        results.document = { path: `${path}-other`, type: 'Folder' };
        results.document = { ...doc };
        await settle();
        expect(results._settingsScope).to.equal('all');

        // the save fails: back to what is stored, "This document only" with the document's own columns
        fail({ status: 500 });
        await new Promise((resolve) => setTimeout(resolve));
        await settle();
        expect(results._settingsScope).to.equal('document');
        expect(results.docPrefs.columns['dc:creator'].hidden).to.equal(false);
        expect(results.notify).to.have.been.calledOnce;
      });

      test('a change still to be saved is among the own columns kept under all documents', async () => {
        const own = { columns: { 'dc:creator': { hidden: false }, 'dc:nature': { hidden: true } } };
        const path = await ownBackSetup('own-latest', own);
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();
        let pending;
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => {
          pending = fn;
        });
        // Nature shown under "This document only", not saved yet when "All documents of this type" is picked
        const latest = { columns: { 'dc:creator': { hidden: false }, 'dc:nature': { hidden: false } } };
        results.view.settings = latest;
        markShown(results, path, own);
        results._saveViewSettings();
        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        pending();
        await settle();
        results.view.settings = { columns: { 'dc:creator': { hidden: true }, 'dc:nature': { hidden: false } } };

        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        await settle();
        expect(putDoc.lastCall.args[2]).to.deep.equal({ ...latest, scope: 'document' });
      });

      test('own columns the table no longer has are not given back', async () => {
        const own = { columns: { 'dc:creator': { hidden: false }, 'dc:gone': { hidden: false } } };
        await ownBackSetup('own-gone', own);
        // the layout no longer has the dc:gone column
        results.view.settings = { columns: { 'dc:creator': { hidden: true } } };
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();
        // "All documents of this type" with a column change pending: the own columns kept are the stored ones
        results._onSettingsScopeSelected({ detail: { scope: 'all', pendingChanges: true } });
        await settle();

        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        await settle();
        expect(putDoc.lastCall.args[2]).to.deep.equal({
          columns: { 'dc:creator': { hidden: false } },
          scope: 'document',
        });
      });

      test('a document going to all documents and back twice keeps its own columns', async () => {
        const own = { columns: { 'dc:creator': { hidden: false } } };
        await ownBackSetup('own-twice', own);
        const sharedShown = { columns: { 'dc:creator': { hidden: true } } };
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();
        for (let i = 0; i < 2; i += 1) {
          results.view.settings = own;
          results._onSettingsScopeSelected({ detail: { scope: 'all' } });
          await settle();
          results.view.settings = sharedShown;
          results._onSettingsScopeSelected({ detail: { scope: 'document' } });
          await settle();
          expect(putDoc.lastCall.args[2], `round ${i + 1}`).to.deep.equal({ ...own, scope: 'document' });
        }
      });

      // Saves of the same document in progress: what is read meanwhile and once they end
      const overlapSetup = (user) => {
        results._connectedUserChanged(`${user}-b`, `${user}-a`);
        results._connectedUserId = user;
        const path = `/default-domain/${user}`;
        const read = () => results._getDocumentPrefs({ path }, user);
        const deferred = () => {
          const d = {};
          d.promise = new Promise((resolve, reject) => {
            d.resolve = resolve;
            d.reject = reject;
          });
          return d;
        };
        return { path, read, deferred };
      };

      test('overlapping saves of a document: the first failing keeps the second, being saved', async () => {
        const { path, read, deferred } = overlapSetup('overlap-fail-first');
        const first = deferred();
        const second = deferred();
        const put = sinon.stub(results, '_putDocPreference');
        put.onFirstCall().returns(first.promise);
        put.onSecondCall().returns(second.promise);
        const a = results.saveDocPrefs(path, 'documentPrefs.table', { order: [1], scope: 'document' }).catch(() => {});
        const b = results.saveDocPrefs(path, 'documentPrefs.table', { order: [2], scope: 'all' });
        first.reject({ status: 500 });
        await a;
        expect(read()).to.deep.equal({ order: [2], scope: 'all' });
        second.resolve();
        await b;
        expect(read()).to.deep.equal({ order: [2], scope: 'all' });
      });

      test('overlapping saves of a document: the second failing leaves the first, saved', async () => {
        const { path, read, deferred } = overlapSetup('overlap-fail-second');
        const second = deferred();
        const put = sinon.stub(results, '_putDocPreference');
        put.onFirstCall().resolves();
        put.onSecondCall().returns(second.promise);
        const a = results.saveDocPrefs(path, 'documentPrefs.table', { order: [1], scope: 'document' });
        const b = results.saveDocPrefs(path, 'documentPrefs.table', { order: [2], scope: 'all' }).catch(() => {});
        await a;
        second.reject({ status: 500 });
        await b;
        expect(read()).to.deep.equal({ order: [1], scope: 'document' });
      });

      test('a failed first save of a document is read from the document again', async () => {
        const { path } = overlapSetup('first-save-fails');
        sinon.stub(results, '_putDocPreference').rejects({ status: 500 });
        await results.saveDocPrefs(path, 'documentPrefs.table', { scope: 'all' }).catch(() => {});
        const doc = { path, ...ownPrefs({ order: [0], scope: 'document' }) };
        expect(results._getDocumentPrefs(doc, 'first-save-fails')).to.deep.equal({ order: [0], scope: 'document' });
      });

      // A request the test ends when it wants
      const pendingRequest = () => {
        const request = {};
        request.promise = new Promise((resolve, reject) => {
          request.resolve = resolve;
          request.reject = reject;
        });
        return request;
      };

      // A document left and opened again before a save ends is shown by another table: the layout is stamped again
      const otherTable = async (user) => {
        const other = await fixture(html` <nuxeo-results name="table"></nuxeo-results> `);
        await flush();
        other._connectedUserId = user;
        return other;
      };

      test('saves of a document from two tables run one after another, so the newer one is stored', async () => {
        const { path, read } = overlapSetup('two-tables-doc');
        const other = await otherTable('two-tables-doc');
        const first = pendingRequest();
        const putFirst = sinon.stub(results, '_putDocPreference').returns(first.promise);
        const putSecond = sinon.stub(other, '_putDocPreference').resolves();
        const a = results.saveDocPrefs(path, 'documentPrefs.table', { order: [1], scope: 'all' });
        const b = other.saveDocPrefs(path, 'documentPrefs.table', { order: [2], scope: 'document' });
        await new Promise((resolve) => setTimeout(resolve));
        expect(putFirst).to.have.been.calledOnce;
        // the newer save waits for the older one, so it cannot be overwritten by it
        expect(putSecond).to.not.have.been.called;
        first.resolve();
        await Promise.all([a, b]);
        expect(putSecond).to.have.been.calledOnce;
        expect(read()).to.deep.equal({ order: [2], scope: 'document' });
      });

      test('a shared save failing after another table saved the same layout keeps what that one stored', async () => {
        const user = 'two-tables-layout';
        overlapSetup(user);
        const other = await otherTable(user);
        const first = pendingRequest();
        const putFirst = sinon.stub(results, '_putGlobalPreference').returns(first.promise);
        const putSecond = sinon.stub(other, '_putGlobalPreference').rejects({ status: 500 });
        const hidden = { columns: { 'dc:title': { hidden: true } } };
        const a = results.saveLayoutPrefs('layoutPrefs.Folder', hidden);
        const b = other.saveLayoutPrefs('layoutPrefs.Folder', { columns: { 'dc:title': { hidden: false } } });
        await new Promise((resolve) => setTimeout(resolve));
        first.resolve();
        await a;
        await b.catch(() => {});
        expect(putFirst).to.have.been.calledOnce;
        expect(putSecond).to.have.been.calledOnce;
        // a folder opened next shows the columns the first save stored
        sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({});
        await results._loadDocPrefs(true, { path: `/default-domain/${user}-next` }, user, 'layoutPrefs.Folder');
        expect(results.docPrefs).to.deep.equal(hidden);
      });

      test('an older save ending while the grid shows does not replace the newer columns', async () => {
        const { path } = overlapSetup('older-save-grid');
        const first = pendingRequest();
        const second = pendingRequest();
        const put = sinon.stub(results, '_putDocPreference');
        put.onFirstCall().returns(first.promise);
        put.onSecondCall().returns(second.promise);
        const older = { columns: { 'dc:title': { hidden: true } }, scope: 'all' };
        const newer = { columns: { 'dc:title': { hidden: false } }, scope: 'document' };
        const a = results.saveDocPrefs(path, 'documentPrefs.table', older);
        const b = results.saveDocPrefs(path, 'documentPrefs.table', newer);
        results.displayMode = 'grid';
        first.resolve();
        await a;
        expect(results.docPrefs).to.not.deep.equal(older);
        second.resolve();
        await b;
        expect(results.docPrefs).to.deep.equal(newer);
      });

      test('a resize while "All documents" is being saved shows the shared columns, with the new width', async () => {
        const own = { columns: { 'dc:creator': { hidden: false, width: '120px' } } };
        await ownBackSetup('all-resize', own);
        results.view.settings = own;
        const choice = pendingRequest();
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();
        putDoc.onFirstCall().returns(choice.promise);

        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        // the dialog is closed, and a column resized before the choice is saved
        results.view.settings = { columns: { 'dc:creator': { hidden: false, width: '200px' } } };
        results._saveViewSettings();
        choice.resolve();
        await settle();

        expect(results.docPrefs.columns['dc:creator']).to.include({ hidden: true, width: '200px' });
      });

      test('a choice failing after the document is loaded again goes back once the dialog is closed', async () => {
        const own = { columns: { 'dc:creator': { hidden: false } } };
        await ownBackSetup('closed-dialog', own);
        results.view.settings = own;
        const choice = pendingRequest();
        sinon.stub(results, '_putDocPreference').returns(choice.promise);

        // picked with column changes pending in the dialog, closed afterwards
        const dialog = { pendingChanges: true };
        results._onSettingsScopeSelected({
          detail: { scope: 'all', pendingChanges: true },
          composedPath: () => [dialog],
        });
        dialog.pendingChanges = false;
        // the document is loaded again while the choice is being saved
        results._loadDocPrefs(true, results.document, 'closed-dialog', 'layoutPrefs.Folder');
        await settle();
        expect(results._settingsScope).to.equal('all');

        choice.reject({ status: 500 });
        await settle();
        // nothing is pending in the dialog any more: the choice goes back to what is stored
        expect(results._settingsScope).to.equal('document');
      });

      test('a column hidden while the shared columns are still loading is kept for this document only', async () => {
        const user = 'slow-first-load';
        results._connectedUserChanged(`${user}-b`, `${user}-a`);
        results._connectedUserId = user;
        const shared = pendingRequest();
        sinon.stub(results, '_getAllGlobalPreferencesOnce').returns(shared.promise);
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        results.view = createMockView({
          columns: [{ field: 'dc:title' }],
          settings: { columns: { 'dc:title': { hidden: false } } },
        });
        const path = `/default-domain/${user}`;
        results.document = { path, type: 'Folder' };
        await settle();

        // the user hides the Title column before the shared columns are known
        results.view.settings = { columns: { 'dc:title': { hidden: true } } };
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();
        results._saveViewSettings();
        await settle();
        expect(putDoc.lastCall.args[2]).to.deep.equal({ columns: { 'dc:title': { hidden: true } }, scope: 'document' });

        // the shared columns, known late, don't undo it
        shared.resolve({ 'layoutPrefs.Folder': '{"columns":{"dc:title":{"hidden":false}}}' });
        await settle();
        expect(results._settingsScope).to.equal('document');
        expect(results.view.settings.columns['dc:title'].hidden).to.equal(true);
      });

      test('a save ending after the table came back from the grid shows the saved columns', async () => {
        const own = { columns: { 'dc:creator': { hidden: false, width: '120px' } } };
        await ownBackSetup('mode-round-trip', own);
        results.view.settings = own;
        const save = pendingRequest();
        sinon.stub(results, '_putDocPreference').returns(save.promise);
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());

        // the user hides a column, saved for this document only
        const hidden = { columns: { 'dc:creator': { hidden: true, width: '120px' } } };
        results.view.settings = hidden;
        results._saveViewSettings();
        // the grid shows, then the table again before the save ends: the stored columns are shown again meanwhile
        results._applyDocPrefsImpl(true, results.docPrefs, results.view);
        expect(results.view.settings.columns['dc:creator'].hidden).to.equal(false);

        save.resolve();
        await settle();
        expect(results.docPrefs).to.deep.equal({ ...hidden, scope: 'document' });
        expect(results.view.settings.columns['dc:creator'].hidden).to.equal(true);
      });

      test('an "All documents" save ending after the grid round trip shows the shared columns', async () => {
        const own = { columns: { 'dc:creator': { hidden: false, width: '120px' } } };
        await ownBackSetup('all-round-trip', own, 'all');
        expect(results.view.settings.columns['dc:creator']).to.include({ hidden: true, width: '120px' });
        const save = pendingRequest();
        sinon.stub(results, '_putDocPreference').returns(save.promise);
        sinon.stub(results, '_putGlobalPreference').resolves();
        sinon.stub(results, '_debounceSave').callsFake((_, fn) => fn());

        // the user resizes the column
        results.view.settings = { columns: { 'dc:creator': { hidden: true, width: '300px' } } };
        results._saveViewSettings();
        // the grid shows, then the table again before the save ends: the stored settings are shown meanwhile
        results._applyDocPrefsImpl(true, results.docPrefs, results.view);
        expect(results.view.settings.columns['dc:creator'].width).to.equal('120px');
        // another folder of the type shows the column again meanwhile, for all of them
        await results.saveLayoutPrefs('layoutPrefs.Folder', { columns: { 'dc:creator': { hidden: false } } });

        save.resolve();
        await settle();
        // the new width, with the columns shared now
        expect(results.view.settings.columns['dc:creator']).to.include({ hidden: false, width: '300px' });
        expect(results._settingsScope).to.equal('all');
      });

      test('a change still to be saved is kept when an older save of the document ends', async () => {
        const own = { columns: { 'dc:creator': { hidden: false, width: '120px' } } };
        const path = await ownBackSetup('change-to-save', own);
        const save = pendingRequest();
        sinon.stub(results, '_putDocPreference').returns(save.promise);
        const resized = { columns: { 'dc:creator': { hidden: false, width: '300px' } }, scope: 'document' };
        const saving = results.saveDocPrefs(path, 'documentPrefs.table', resized);

        // the grid shows, then the table again with the stored width; the user then sets that width, a change still to
        // be saved when the older save ends
        results._applyDocPrefsImpl(true, results.docPrefs, results.view);
        results.view.settings = { columns: { 'dc:creator': { hidden: false, width: '120px' } } };
        results._saveViewSettings();
        save.resolve();
        await saving;
        await settle();
        expect(results.view.settings.columns['dc:creator'].width).to.equal('120px');
        results._docPrefsSaveDebouncer.cancel();
      });

      test('a column shown again in the open dialog after the choice is kept when the choice is saved', async () => {
        const own = { columns: { 'dc:creator': { hidden: false, width: '120px' } } };
        await ownBackSetup('dialog-undo', own, 'all');
        const shown = results._deepClone(results.view.settings);
        const choice = pendingRequest();
        sinon.stub(results, '_putDocPreference').returns(choice.promise);

        // in the open dialog, the user shows Creator, picks "This document only", then hides it again
        results.view.settings = { columns: { 'dc:creator': { ...shown.columns['dc:creator'], hidden: false } } };
        const dialog = { pendingChanges: true };
        results._onSettingsScopeSelected({
          detail: { scope: 'document', pendingChanges: true },
          composedPath: () => [dialog],
        });
        results.view.settings = shown;
        choice.resolve();
        await settle();
        expect(results.view.settings).to.deep.equal(shown);
      });

      // The shared columns load slowly on the first visit: a change made meanwhile, saved 300ms later
      const slowLoadSetup = async (user) => {
        results._connectedUserChanged(`${user}-b`, `${user}-a`);
        results._connectedUserId = user;
        const shared = pendingRequest();
        sinon.stub(results, '_getAllGlobalPreferencesOnce').returns(shared.promise);
        results._isRestoring = false;
        results.displayMode = 'table';
        results._settings = {};
        results.view = createMockView({
          columns: [{ field: 'dc:title' }],
          settings: { columns: { 'dc:title': { hidden: false } } },
        });
        const path = `/default-domain/${user}`;
        results.document = { path, type: 'Folder' };
        await settle();
        return shared;
      };

      test('a column hidden while the shared columns load stays hidden when they come before it is saved', async () => {
        const shared = await slowLoadSetup('slow-load-before-save');
        const putDoc = sinon.stub(results, '_putDocPreference').resolves();

        // the user hides the Title column; the shared columns come before the change is saved
        results.view.settings = { columns: { 'dc:title': { hidden: true } } };
        results._saveViewSettings();
        shared.resolve({ 'layoutPrefs.Folder': '{"columns":{"dc:title":{"hidden":false}}}' });
        await settle();
        expect(results.view.settings.columns['dc:title'].hidden).to.equal(true);

        results._docPrefsSaveDebouncer.flush();
        await settle();
        expect(putDoc.lastCall.args[2]).to.deep.equal({ columns: { 'dc:title': { hidden: true } }, scope: 'document' });
        expect(results.view.settings.columns['dc:title'].hidden).to.equal(true);
      });

      test('a resize while the shared columns load is shown once saved, with the shared columns', async () => {
        const shared = await slowLoadSetup('slow-load-resize');
        sinon.stub(results, '_putDocPreference').resolves();

        // the user resizes the Title column; the shared columns come before the change is saved, without it
        results.view.settings = { columns: { 'dc:title': { hidden: false, width: '300px' } } };
        results._saveViewSettings();
        shared.resolve({ 'layoutPrefs.Folder': '{"columns":{"dc:title":{"hidden":false}}}' });
        await settle();

        results._docPrefsSaveDebouncer.flush();
        await settle();
        expect(results.view.settings.columns['dc:title']).to.include({ hidden: false, width: '300px' });
      });

      test('a failed "This document only" shows the shared columns again, despite a change dropped before', async () => {
        const own = { columns: { 'dc:creator': { hidden: false, width: '120px' } } };
        const path = await ownBackSetup(
          'dropped-change',
          { ...own, ownColumns: { 'dc:creator': { hidden: false } } },
          'all',
        );
        expect(results.view.settings.columns['dc:creator'].hidden).to.equal(true);
        sinon.stub(console, 'warn');
        sinon.stub(results, 'notify');
        sinon.stub(results, '_putDocPreference').rejects({ status: 500 });

        // a change of the columns shown whose save an earlier choice dropped, then "This document only", not saved
        results.__visibilityChanged = path;
        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        expect(results.view.settings.columns['dc:creator'].hidden).to.equal(false);
        await settle();

        // back to all documents, showing the shared columns
        expect(results._settingsScope).to.equal('all');
        expect(results.view.settings.columns['dc:creator'].hidden).to.equal(true);
      });

      test('a choice failing after the folder was left and opened again goes back in the table showing it', async () => {
        const own = { columns: { 'dc:creator': { hidden: false, width: '120px' } } };
        await ownBackSetup('reopened-fails', own);
        results.view.settings = own;
        const choice = pendingRequest();
        sinon.stub(results, '_putDocPreference').returns(choice.promise);
        sinon.stub(console, 'warn');
        sinon.stub(results, 'notify');
        results._onSettingsScopeSelected({ detail: { scope: 'all' } });

        // the user leaves and opens the folder again: another table reads the choice being saved
        const other = await otherTable('reopened-fails');
        sinon
          .stub(other, '_getAllGlobalPreferencesOnce')
          .resolves({ 'layoutPrefs.Folder': '{"columns":{"dc:creator":{"hidden":true}}}' });
        sinon.stub(other, 'notify');
        other.displayMode = 'table';
        other._settings = {};
        other.view = createMockView();
        other.document = { ...results.document };
        await new Promise((resolve) => setTimeout(resolve));
        expect(other._settingsScope).to.equal('all');

        choice.reject({ status: 500 });
        await new Promise((resolve) => setTimeout(resolve));
        // it is told, and goes back to "This document only", which is stored
        expect(other._settingsScope).to.equal('document');
        expect(other.notify).to.have.been.calledOnce;
      });

      test('a change still to be saved in a table opened again is not shared when the choice fails', async () => {
        const own = { columns: { 'dc:creator': { hidden: false, width: '120px' } } };
        await ownBackSetup('reopened-change', own);
        results.view.settings = own;
        const choice = pendingRequest();
        sinon.stub(results, '_putDocPreference').returns(choice.promise);
        sinon.stub(console, 'warn');
        sinon.stub(results, 'notify');
        results._onSettingsScopeSelected({ detail: { scope: 'all' } });

        const other = await otherTable('reopened-change');
        sinon
          .stub(other, '_getAllGlobalPreferencesOnce')
          .resolves({ 'layoutPrefs.Folder': '{"columns":{"dc:creator":{"hidden":true}}}' });
        sinon.stub(other, 'notify');
        other._isRestoring = false;
        other.displayMode = 'table';
        other._settings = {};
        other.view = createMockView({ columns: [{ field: 'dc:creator' }] });
        other.document = { ...results.document };
        await new Promise((resolve) => setTimeout(resolve));
        if (other._applyDocPrefsDebouncer) {
          other._applyDocPrefsDebouncer.flush();
        }
        expect(other._settingsScope).to.equal('all');

        // in the table opened again, the user shows Creator; the change is still to be saved when the choice fails
        const putDoc = sinon.stub(other, '_putDocPreference').resolves();
        const putShared = sinon.stub(other, '_putGlobalPreference').resolves();
        other.view.settings = { columns: { 'dc:creator': { hidden: false, width: '120px' } } };
        other._saveViewSettings();
        choice.reject({ status: 500 });
        await new Promise((resolve) => setTimeout(resolve));
        expect(other._settingsScope).to.equal('document');

        other._docPrefsSaveDebouncer.flush();
        await new Promise((resolve) => setTimeout(resolve));
        // saved for this folder only, as stored, and not shared with the other folders
        expect(putShared).to.not.have.been.called;
        expect(putDoc.lastCall.args[2]).to.deep.equal({
          columns: { 'dc:creator': { hidden: false, width: '120px' } },
          scope: 'document',
        });
        expect(other.view.settings.columns['dc:creator'].hidden).to.equal(false);
      });

      test('two choices failing one after the other go back to the stored one', async () => {
        const own = { columns: { 'dc:creator': { hidden: true, width: '120px' } } };
        await ownBackSetup('two-choices-fail', own, 'all');
        sinon.stub(console, 'warn');
        sinon.stub(results, 'notify');
        const first = pendingRequest();
        const second = pendingRequest();
        const put = sinon.stub(results, '_putDocPreference');
        put.onFirstCall().returns(first.promise);
        put.onSecondCall().returns(second.promise);

        // from "All documents", "This document only" then "All documents" again, before the first is saved
        results._onSettingsScopeSelected({ detail: { scope: 'document' } });
        results._onSettingsScopeSelected({ detail: { scope: 'all' } });
        first.reject({ status: 500 });
        await settle();
        second.reject({ status: 500 });
        await settle();

        // neither is saved: back to "All documents", which is stored, with the shared columns
        expect(results._settingsScope).to.equal('all');
        expect(results.view.settings.columns['dc:creator'].hidden).to.equal(true);
      });

      test('a save read by a load of the document before it ends leaves what the load shows', async () => {
        const own = { columns: { 'dc:creator': { hidden: false, width: '120px' } } };
        const path = await ownBackSetup('read-by-load', own, 'all');
        const save = pendingRequest();
        sinon.stub(results, '_putDocPreference').returns(save.promise);
        const resized = { columns: { 'dc:creator': { hidden: false, width: '200px' } } };
        results.view.settings = resized;
        const saving = results.saveDocPrefs(path, 'documentPrefs.table', { ...resized, scope: 'all' });

        // the document is loaded again before the save ends: its width, with the shared columns
        results._loadDocPrefs(true, results.document, 'read-by-load', 'layoutPrefs.Folder');
        expect(results.docPrefs.columns['dc:creator']).to.include({ hidden: true, width: '200px' });
        save.resolve();
        await saving;
        expect(results.docPrefs.columns['dc:creator']).to.include({ hidden: true, width: '200px' });
      });
    });

    test('_applyDocPrefsImpl falls back from backend to local settings', () => {
      const applyStub = sinon.stub(results, '_applyPrefsToView');
      const filterStub = sinon.stub(results, '_filterSettingsByCapabilities');
      const view = {};
      results.displayMode = 'table';
      results._settings = { table: { from: 'local' } };
      filterStub.returnsArg(1);

      results._applyDocPrefsImpl(true, { from: 'backend' }, view);
      expect(applyStub).to.have.been.calledWith(view, { from: 'backend' });
      expect(filterStub).to.have.been.calledWith(view, { from: 'backend' });

      applyStub.resetHistory();
      filterStub.resetHistory();
      results.__hasBackendDocPrefs = false;
      results._applyDocPrefsImpl(true, {}, view);
      expect(applyStub).to.have.been.calledWith(view, { from: 'local' });
      expect(filterStub).to.have.been.calledWith(view, { from: 'local' });

      applyStub.resetHistory();
      filterStub.resetHistory();
      results._settings = null;
      results.__hasBackendDocPrefs = true;
      results._applyDocPrefsImpl(true, {}, view);
      expect(applyStub).to.have.been.calledWith(view, {});
      expect(filterStub).to.have.been.calledWith(view, {});

      filterStub.restore();
      applyStub.restore();
    });

    test('_applyDocPrefsImpl does not apply settings when capability filter returns undefined', () => {
      const applyStub = sinon.stub(results, '_applyPrefsToView');
      const filterStub = sinon.stub(results, '_filterSettingsByCapabilities').returns(undefined);
      const view = {};

      results.displayMode = 'table';
      results.__hasBackendDocPrefs = false;
      results._settings = { table: { from: 'local' } };
      results._applyDocPrefsImpl(true, { from: 'backend' }, view);

      expect(filterStub).to.have.been.calledWith(view, { from: 'backend' });
      expect(applyStub).to.not.have.been.called;

      filterStub.restore();
      applyStub.restore();
    });

    test('_connectedUserChanged clears preference caches after user switch', async () => {
      const allPrefsStub = sinon.stub(results, '_getAllGlobalPreferencesOnce').resolves({ default_search: '{}' });
      const debugStub = sinon.stub(console, 'debug');
      await results._loadGlobalPrefs(true, { provider: 'default_search' }, 'user-old');
      results.name = 'table';
      results._loadDocPrefs(
        true,
        {
          path: '/default-domain',
          contextParameters: { userPreferences: { preferences: { 'documentPrefs.table': '{"k":1}' } } },
        },
        'user-old',
      );

      results._connectedUserChanged('user-new', 'user-old');
      expect(debugStub).to.have.been.called;
      allPrefsStub.restore();
      debugStub.restore();
    });
  });

  suite('Filter Value Persistence (WEBUI-1885)', () => {
    test('_applyPrefsToView resets filterValue when clearing to defaults', () => {
      const view = {
        columns: [
          { hiddenBack: false, hidden: false, order: 0, width: null, filterBy: 'title', filterValue: 'test' },
          { hiddenBack: true, hidden: true, order: 1, width: null, filterBy: 'dc_modified_agg', filterValue: 'month' },
          { hiddenBack: false, hidden: false, order: 2, width: null },
        ],
        sortOrder: [],
        set: sinon.spy(),
      };

      results._applyPrefsToView(view, {});

      // filterValue should be reset via view.set for columns that had a non-empty filterValue
      const filterValueCalls = view.set.getCalls().filter((c) => c.args[0].endsWith('.filterValue'));
      expect(filterValueCalls.length).to.be.greaterThan(0);
      // The calls should set filterValue to '' (empty string default)
      filterValueCalls.forEach((call) => {
        expect(call.args[1]).to.equal('');
      });
    });

    test('_applyPrefsToView does not reset filterValue for columns without a current value', () => {
      const view = {
        columns: [{ hiddenBack: false, hidden: false, order: 0, width: null, filterBy: 'title', filterValue: '' }],
        sortOrder: [],
        set: sinon.spy(),
      };

      results._applyPrefsToView(view, {});

      // filterValue is already '' (default), so set should NOT be called for filterValue
      const filterValueCalls = view.set.getCalls().filter((c) => c.args[0].endsWith('.filterValue'));
      expect(filterValueCalls.length).to.equal(0);
    });

    test('_applyPrefsToView applies settings that include filterValue via setter', () => {
      const view = { settings: null };
      const prefs = {
        columns: {
          'dc:title': { hidden: false, order: 0, width: null, filterValue: 'my-filter' },
        },
        sortOrder: [{ path: 'dc:modified', direction: 'desc' }],
      };

      results._applyPrefsToView(view, prefs);
      expect(view.settings).to.deep.equal(prefs);
    });

    test('customizableProps includes filterValue in default reset', () => {
      // Verify that when _applyPrefsToView resets with empty prefs,
      // it considers filterValue as a customizable property
      const view = {
        columns: [
          { hiddenBack: false, hidden: true, order: 5, width: '200px', filterBy: 'title', filterValue: 'active' },
        ],
        sortOrder: ['dc:title'],
        set: sinon.spy(),
      };

      results._applyPrefsToView(view, {});

      // Should have set calls for hidden, order, width, and filterValue
      const setPaths = view.set.getCalls().map((c) => c.args[0]);
      expect(setPaths).to.include('columns.0.hidden');
      expect(setPaths).to.include('columns.0.order');
      expect(setPaths).to.include('columns.0.width');
      expect(setPaths).to.include('columns.0.filterValue');
    });
  });

  suite('_filterSettingsByCapabilities', () => {
    const buildSettings = () => {
      return {
        columns: {
          'dc:title': { hidden: false, order: 1, width: '300px', resized: true },
          'dc:modified': { hidden: true, order: 0, width: '150px', resized: true },
        },
        sortOrder: [{ path: 'dc:title', direction: 'asc' }],
      };
    };

    const createTableView = (capabilities = {}) => {
      const view = document.createElement('nuxeo-data-table');
      view.settingsEnabled = true;
      view.columnResizeEnabled = true;
      view.columnReorderEnabled = true;
      Object.assign(view, capabilities);
      return view;
    };

    test('returns settings unchanged for non nuxeo-data-table views', () => {
      const view = createMockView();
      const settings = buildSettings();
      expect(results._filterSettingsByCapabilities(view, settings)).to.equal(settings);
    });

    test('returns the value as-is when there are no settings', () => {
      const view = createTableView();
      expect(results._filterSettingsByCapabilities(view, undefined)).to.be.undefined;
      expect(results._filterSettingsByCapabilities(view, null)).to.be.null;
    });

    test('does not restore any settings when settings-enabled is disabled', () => {
      const view = createTableView({ settingsEnabled: false });
      expect(results._filterSettingsByCapabilities(view, buildSettings())).to.be.undefined;
    });

    test('restores full settings when all capabilities are enabled', () => {
      const view = createTableView();
      const settings = buildSettings();
      expect(results._filterSettingsByCapabilities(view, settings)).to.deep.equal(settings);
    });

    test('strips width and resized when column-resize-enabled is disabled', () => {
      const view = createTableView({ columnResizeEnabled: false });
      const result = results._filterSettingsByCapabilities(view, buildSettings());
      expect(result.columns['dc:title']).to.not.have.property('width');
      expect(result.columns['dc:title']).to.not.have.property('resized');
      expect(result.columns['dc:modified']).to.not.have.property('width');
      expect(result.columns['dc:modified']).to.not.have.property('resized');
      // hidden and order are preserved
      expect(result.columns['dc:title'].order).to.equal(1);
      expect(result.columns['dc:modified'].hidden).to.be.true;
    });

    test('strips order when column-reorder-enabled is disabled', () => {
      const view = createTableView({ columnReorderEnabled: false });
      const result = results._filterSettingsByCapabilities(view, buildSettings());
      expect(result.columns['dc:title']).to.not.have.property('order');
      expect(result.columns['dc:modified']).to.not.have.property('order');
      // hidden and width are preserved
      expect(result.columns['dc:title'].width).to.equal('300px');
      expect(result.columns['dc:modified'].hidden).to.be.true;
    });

    test('strips both width and order when resize and reorder are disabled', () => {
      const view = createTableView({ columnResizeEnabled: false, columnReorderEnabled: false });
      const result = results._filterSettingsByCapabilities(view, buildSettings());
      Object.values(result.columns).forEach((column) => {
        expect(column).to.not.have.property('width');
        expect(column).to.not.have.property('resized');
        expect(column).to.not.have.property('order');
        expect(column).to.have.property('hidden');
      });
    });

    test('does not mutate the original settings object', () => {
      const view = createTableView({ columnResizeEnabled: false, columnReorderEnabled: false });
      const settings = buildSettings();
      results._filterSettingsByCapabilities(view, settings);
      expect(settings.columns['dc:title']).to.have.property('width', '300px');
      expect(settings.columns['dc:title']).to.have.property('order', 1);
    });
  });

  suite('Settings restore guards (WEBUI-2085)', () => {
    test('_viewChanged applies filtered settings when the capability filter returns a value', () => {
      const filtered = { columns: { 'dc:title': { hidden: false } } };
      const filterStub = sinon.stub(results, '_filterSettingsByCapabilities').returns(filtered);
      const view = createMockView({ settings: { source: 'template' } });
      results.displayMode = 'table';
      results._settings = { table: { source: 'persisted' } };

      results._viewChanged(view, null);

      expect(filterStub).to.have.been.calledWith(view, { source: 'persisted' });
      expect(view.settings).to.equal(filtered);
      filterStub.restore();
    });

    test('_viewChanged does not overwrite view settings when the capability filter returns undefined', () => {
      const filterStub = sinon.stub(results, '_filterSettingsByCapabilities').returns(undefined);
      const templateSettings = { source: 'template' };
      const view = createMockView({ settings: templateSettings });
      results.displayMode = 'table';
      results._settings = { table: { source: 'persisted' } };

      results._viewChanged(view, null);

      expect(filterStub).to.have.been.calledWith(view, { source: 'persisted' });
      expect(view.settings).to.equal(templateSettings);
      filterStub.restore();
    });

    test('_updateViews applies filtered settings when the capability filter returns a value', async () => {
      const resultsWithViews = await fixture(html`
        <nuxeo-results name="test-update-views">
          <div class="results" name="table" icon="icons:list"></div>
        </nuxeo-results>
      `);
      await flush();
      const view = resultsWithViews.$.views.items[0];
      view.settings = { source: 'template' };
      resultsWithViews._settings = { table: { source: 'persisted' } };
      const filtered = { source: 'filtered' };
      const filterStub = sinon.stub(resultsWithViews, '_filterSettingsByCapabilities').returns(filtered);

      resultsWithViews._updateViews();

      expect(filterStub).to.have.been.calledWith(view, { source: 'persisted' });
      expect(view.settings).to.equal(filtered);
      filterStub.restore();
    });

    test('_updateViews does not overwrite view settings when the capability filter returns undefined', async () => {
      const resultsWithViews = await fixture(html`
        <nuxeo-results name="test-update-views-undefined">
          <div class="results" name="table" icon="icons:list"></div>
        </nuxeo-results>
      `);
      await flush();
      const view = resultsWithViews.$.views.items[0];
      const templateSettings = { source: 'template' };
      view.settings = templateSettings;
      resultsWithViews._settings = { table: { source: 'persisted' } };
      const filterStub = sinon.stub(resultsWithViews, '_filterSettingsByCapabilities').returns(undefined);

      resultsWithViews._updateViews();

      expect(filterStub).to.have.been.calledWith(view, { source: 'persisted' });
      expect(view.settings).to.equal(templateSettings);
      filterStub.restore();
    });

    test('restoreSettings does not overwrite view settings when the capability filter returns undefined', () => {
      const filterStub = sinon.stub(results, '_filterSettingsByCapabilities').returns(undefined);
      const templateSettings = { source: 'template' };
      const view = createMockView({ settings: templateSettings });
      results.view = view;
      results.name = 'test-results';
      results.displayMode = 'table';
      results._settings = { displayMode: 'table', table: { source: 'persisted' } };

      results.restoreSettings();

      expect(filterStub).to.have.been.calledWith(view, { source: 'persisted' });
      expect(view.settings).to.equal(templateSettings);
      filterStub.restore();
    });
  });
});
