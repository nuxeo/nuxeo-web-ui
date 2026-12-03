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
import '@polymer/polymer/polymer-legacy.js';

import '@polymer/iron-localstorage/iron-localstorage.js';
import '@polymer/iron-pages/iron-pages.js';
import '@polymer/paper-icon-button/paper-icon-button.js';
import '@nuxeo/nuxeo-elements/nuxeo-connection.js';
import '@nuxeo/nuxeo-ui-elements/nuxeo-slots.js';
import { config } from '@nuxeo/nuxeo-elements';
import { NotifyBehavior } from '@nuxeo/nuxeo-elements/nuxeo-notify-behavior.js';
import { FormatBehavior } from '@nuxeo/nuxeo-ui-elements/nuxeo-format-behavior.js';
import { RoutingBehavior } from '@nuxeo/nuxeo-ui-elements/nuxeo-routing-behavior.js';
import '@nuxeo/nuxeo-ui-elements/nuxeo-i18n-behavior.js';
import '@nuxeo/nuxeo-ui-elements/nuxeo-quick-filters/nuxeo-quick-filters.js';
import '@nuxeo/nuxeo-ui-elements/widgets/nuxeo-actions-menu.js';
import '@nuxeo/nuxeo-ui-elements/widgets/nuxeo-sort-select.js';
import '../nuxeo-selection/nuxeo-selection-toolbar.js';
import { Polymer } from '@polymer/polymer/lib/legacy/polymer-fn.js';
import { html } from '@polymer/polymer/lib/utils/html-tag.js';
import { timeOut } from '@polymer/polymer/lib/utils/async.js';
import { Debouncer } from '@polymer/polymer/lib/utils/debounce.js';
import { afterNextRender } from '@polymer/polymer/lib/utils/render-status.js';
import '@nuxeo/nuxeo-elements/nuxeo-resource.js';
import { NuxeoScrollRestoreBehavior } from '../behaviors/nuxeo-scroll-restore-behavior.js';

const hasSelectAllEnabled = config.get('selection.selectAllEnabled', false);

// global (search provider) prefs cache
const __globalPrefsCache = new Map();
// session-only GET /me/preferences promise
let __allGlobalPrefsPromise = null;
// empty maps standing in for a failed GET /me/preferences: never cached, so a later load retries the request
const __unavailablePrefsMaps = new WeakSet();

// doc prefs cache
const __docPrefsCache = new Map();

/**
An element to display results from a page provider.

It supports multiple display modes and handles toggling between them.
Each display mode is associated to a display element which has to be declared as a children with `class="results"` and
must also have a `name` and `icon` to be used as toggle button, ex:

  <nuxeo-data-table class="results" name="table" icon="icon="icons:list">

The current page provider will be injected in each view as `nxProvider` so a property with this name should be available
in each results element.

`<nuxeo-results>` handles also storing of settings for each view in local storage in which case result elements should
expose a `settings` property.

It will also handle refresh and selection actions so it expects elements to include `Polymer.IronResizableBehavior`,
a `selectedItems` property and expose a small API (`clearSelection()`, `selectItems()`) part of
`Nuxeo.PageProviderDisplayBehavior`.

@group Nuxeo UI
@element nuxeo-results
*/

Polymer({
  _template: html`
    <style include="nuxeo-styles">
      :host([loading]) .resultsCount {
        opacity: 0.1;
        transition: opacity 300ms ease-in-out;
      }

      [hidden] {
        display: none !important;
      }

      #views slot::slotted(*),
      #views::slotted(*) /* edge */ {
        display: block;
        position: relative;
        height: var(
          --nuxeo-results-view-height,
          calc(100vh - 130px - (var(--nuxeo-app-top, 0) + var(--nuxeo-app-bottom, 0)))
        );
      }

      /* because some views can delegate actions into the resultActions panel */
      #views slot::slotted(:not([handles-select-all])),
      #views slot::slotted(:not([handles-sorting])),
      #views::slotted(:not([handles-select-all])) /* edge */,
      #views::slotted(:not([handles-sorting])) /* edge */ {
        height: calc(var(--nuxeo-results-view-height, calc(100vh - 130px - var(--nuxeo-app-top))) - 66px);
      }

      .displayMode {
        @apply --nuxeo-action;
      }

      .displayMode:hover {
        @apply --nuxeo-action-hover;
      }

      .main {
        @apply --layout-vertical;
      }

      .resultActions {
        @apply --layout-vertical;
      }

      .commonActions,
      .delegatedActions,
      .viewModes,
      .rightHand {
        @apply --layout-horizontal;
        @apply --layout-center;
      }

      .commonActions,
      .delegatedActions .resultActions,
      .rightHand {
        @apply --layout-wrap;
      }

      .rightHand {
        @apply --layout-flex;
        @apply --layout-end-justified;
      }

      .commonActions,
      .delegatedActions {
        @apply --layout-flex;
      }

      .delegatedActions {
        @apply --iron-data-table-header;
        margin-top: 13px;
      }

      .delegatedActions > *:not(:last-child) {
        margin: 0 22px;
      }

      .resultActions {
        margin-bottom: 16px;
        min-height: 38px;
      }

      .resultActions paper-icon-button {
        width: 2.5em;
        height: 2.5em;
        padding: 0.4em;
        margin-left: 4px;
      }

      .resultsCount {
        opacity: 0.8;
        margin-right: 16px;
        transition: opacity 100ms ease-in-out;
      }

      paper-icon-button[selected] {
        color: var(--icon-toggle-outline-color, var(--nuxeo-action-color-activated));
      }

      nuxeo-actions-menu {
        height: 100%;
        max-width: var(--nuxeo-results-selection-actions-menu-max-width, 280px);
      }

      nuxeo-quick-filters {
        margin-right: 16px;
      }
    </style>

    <nuxeo-connection id="nxcon"></nuxeo-connection>
    <nuxeo-resource id="preferences"></nuxeo-resource>

    <div class="main">
      <nuxeo-selection-toolbar
        id="toolbar"
        selected-items="[[selectedItems]]"
        select-all-active="[[selectAllActive]]"
        class="toolbar"
        on-refresh="_refreshAndFetch"
        on-refresh-display="_refreshDisplay"
        on-clear-selected-items="_clearSelectedItems"
      >
        <slot name="selectionActions">
          <nuxeo-actions-menu>
            <nuxeo-slot name="RESULTS_SELECTION_ACTIONS" model="[[actionContext]]"></nuxeo-slot>
          </nuxeo-actions-menu>
        </slot>
      </nuxeo-selection-toolbar>

      <div class="resultActions" hidden$="[[hideContentViewActions]]">
        <div class="commonActions">
          <span class="resultsCount" aria-live="polite" hidden$="[[!_showResultsCount(nxProvider, resultsCount)]]">
            [[_resultsCountLabel]]
          </span>
          <template is="dom-if" if="[[_displayQuickFilters(displayQuickFilters, view)]]">
            <nuxeo-quick-filters
              quick-filters="{{quickFilters}}"
              on-quick-filters-changed="_handleUserQuickFilterToggle"
            ></nuxeo-quick-filters>
          </template>

          <div class="rightHand">
            <slot name="actions">
              <nuxeo-slot name="RESULTS_ACTIONS" model="[[actionContext]]"></nuxeo-slot>
            </slot>

            <div class="viewModes">
              <template is="dom-repeat" items="[[_displayModes]]">
                <paper-icon-button
                  class="displayMode"
                  icon="[[item.icon]]"
                  title$="[[_displayModeTitle(item, i18n)]]"
                  selected$="[[_isCurrentDisplayMode(item, displayMode)]]"
                  disabled$="[[_isCurrentDisplayMode(item, displayMode)]]"
                  on-tap="_toggleDisplayMode"
                  aria-selected="true"
                >
                </paper-icon-button>
              </template>
            </div>
          </div>
        </div>
        <div class="delegatedActions" hidden="[[!_displayDelegatedAction(displaySort, view)]]">
          <template is="dom-if" if="[[_displaySelectAll(view, view.selectAllEnabled)]]">
            <nuxeo-checkmark checked="[[_isChecked(selectAllActive, _excludedDocs)]]" on-click="_toggleSelectAll">
            </nuxeo-checkmark>
          </template>
          <template is="dom-if" if="[[_displaySort(displaySort, view)]]">
            <nuxeo-sort-select
              label="[[i18n('results.sortBy')]]"
              options="[[_sortOptions(view, sortOptions)]]"
              selected="{{sortSelected}}"
              on-sort-order-changed="_sortChanged"
            ></nuxeo-sort-select>
          </template>
        </div>
      </div>

      <iron-pages
        id="views"
        attr-for-selected="name"
        selected="{{displayMode}}"
        selected-item="{{view}}"
        on-iron-items-changed="_updateViews"
      >
        <slot></slot>
      </iron-pages>
    </div>

    <iron-localstorage
      id="prefStorage"
      name="[[_localStorageName]]"
      value="{{_settings}}"
      on-iron-localstorage-load="restoreSettings"
      on-iron-localstorage-load-empty="initializeSettings"
      auto-save-disabled
    >
    </iron-localstorage>
  `,

  is: 'nuxeo-results',
  behaviors: [RoutingBehavior, FormatBehavior, NotifyBehavior, NuxeoScrollRestoreBehavior],

  properties: {
    /**
     * the page provider to display results for
     */
    nxProvider: {
      type: Object,
      observer: '_providerChanged',
    },

    /**
     * Used as key for settings in local storage. Without a `name`, no settings are saved/restored.
     */
    name: String,

    /**
     * Scope of the columns shown, as chosen in the column settings, for a document context:
     * - `layout` (default): shared by every document displayed with the same layout (see `prefsLayout`),
     *   so showing or hiding a column in one folder applies to all folders of the same type.
     * - `document`: specific to the current document.
     * Column width, order, sort and filters are always kept per document.
     */
    prefsScope: {
      type: String,
      value: 'layout',
    },

    /**
     * Identifier of the layout sharing table preferences when `prefsScope` is `layout`.
     * Defaults to the document type combined with the element hosting this `nuxeo-results` (plus its `id`), so every
     * document of a type shares its preferences while distinct tables keep their own. Set it to share preferences
     * across document types reusing the same layout (e.g. a layout block).
     */
    prefsLayout: String,

    /**
     * Active display mode. If no `displayMode` is specified, it will fallback to the first display mode found.
     */
    displayMode: {
      type: String,
      notify: true,
    },

    view: {
      type: Object,
      notify: true,
      observer: '_viewChanged',
    },

    /**
     * Document available in the action context.
     */
    document: Object,

    actionContext: {
      type: Object,
      notify: true,
    },
    _settings: {
      type: Object,
    },
    selectedItems: {
      type: Array,
      value: [],
      notify: true,
    },
    columns: {
      type: Array,
      value: [],
    },
    hideContentViewActions: {
      type: Boolean,
      value: false,
      reflectToAttribute: true,
    },
    /**
     * If enabled, it displays the list of quickfilters defined on the associated
     * page provider at the top of the search results.
     */
    displayQuickFilters: {
      type: Boolean,
      value: false,
    },
    /**
     * If `true`, initializing a display mode does not fetch results, so loading the page executes
     * no query. Only the deferred *initial* fetch is suppressed: any user action that asks for
     * results — the enclosing search view's Search button, a sort change, the toolbar refresh or a
     * quick filter toggle — fetches as usual and lifts the deferral for later display-mode changes.
     */
    deferInitialFetch: {
      type: Boolean,
      value: false,
    },
    /**
     * Specify here a subset of quick filters in case you want to
     * specify the ones to be displayed on the search results.
     * Expected format : ['quickfilter1','quickfilter2']
     */
    quickFilters: {
      type: Array,
      notify: true,
    },
    /**
     * If enabled, it allows to sort the results of the search results.
     */
    displaySort: {
      type: Boolean,
      value: false,
    },
    /**
     * Sort option selected by default (can retrieve the one configured in sort-options).
     */
    sortSelected: {
      type: Object,
      observer: '_sortSelectedChanged',
    },
    /**
     * List of properties available to sort the result list.
     * It should be formatted as a JSON array of objects like:
     * ```
     * [
     *   {field: 'dc:title', label: this.i18n('searchResults.sort.field.title'), order: 'asc'},
     *   {field: 'dc:created', label: this.i18n('searchResults.sort.field.created'), order: 'asc', selected: true}
     * ]
     * ```
     */
    sortOptions: {
      type: Array,
      value: [],
    },

    resultsCount: {
      type: Number,
    },

    _resultsCountLabel: {
      type: String,
      computed: '_computeCountLabel(resultsCount)',
    },

    /**
     * `true` if results are being loaded.
     */
    loading: {
      type: Boolean,
      reflectToAttribute: true,
      notify: true,
      readOnly: true,
      value: false,
    },

    _displayModes: Array,

    selectAllActive: {
      type: Boolean,
      notify: true,
      value: false,
    },

    _localStorageName: String,

    _excludedDocs: {
      type: Number,
      value: 0,
    },

    // parsed object to bind to (columns order/sizes/sort etc.)
    globalPrefs: {
      type: Object,
      notify: true,
      value: () => {
        return {};
      },
    },

    // doc-level prefs applied to the view
    docPrefs: {
      type: Object,
      notify: true,
      value: () => {
        return {};
      },
    },

    _prefsSaveDebouncer: Object,

    _connectedUserId: {
      type: String,
    },

    _docPrefsSaveDebouncer: Object,

    // -------------------------
    // Preferences (auto decision)
    // -------------------------
    _shouldUseDocPrefs: {
      type: Boolean,
      computed: '_computeShouldUseDocPrefs(document)',
    },

    _shouldUseGlobalPrefs: {
      type: Boolean,
      computed: '_computeShouldUseGlobalPrefs(document, nxProvider)',
    },

    // identity of the table defining layout (host element + id), resolved on attach; '' when there is no host
    _prefsHost: String,

    // user preference key holding layout-scoped table prefs; empty when prefs are document-scoped
    _layoutPrefsKey: {
      type: String,
      computed: '_computeLayoutPrefsKey(prefsScope, prefsLayout, document, _prefsHost)',
    },

    // where the user's column changes apply: 'all' documents of the layout, or this 'document' only
    _settingsScope: {
      type: String,
      value: 'all',
    },

    __hasBackendDocPrefs: {
      type: Boolean,
      value: false,
    },
  },

  observers: [
    '_selectAllChanged(view)',
    '_rememberSortOrders(view, sortOptions)',
    '_updateActionContext(displayMode, nxProvider.*, nxProvider.sort.*, selectedItems, columns.*, document, view.*)',

    // doc prefs (auto)
    '_loadDocPrefs(_shouldUseDocPrefs, document, _connectedUserId, _layoutPrefsKey)',
    '_applyDocPrefs(_shouldUseDocPrefs, docPrefs, view)',
    '_updateViewSettingsScope(view, _layoutPrefsKey, _settingsScope)',

    // global prefs (auto)
    '_loadGlobalPrefs(_shouldUseGlobalPrefs, nxProvider, _connectedUserId)',
    '_applyGlobalPrefs(_shouldUseGlobalPrefs, globalPrefs, view, displayMode)',
    '_connectedUserChanged(_connectedUserId)',

    // Update localStorage key when name changes (different documents have different names)
    '_updateStorage(name, _connectedUserId)',
    '_enforcePendingQuickFilters(quickFilters.*)',
  ],

  listeners: {
    'settings-changed': '_updateActionContext',
  },

  created() {
    // whether a fetch has already been requested, which lifts any `deferInitialFetch` suppression
    this._fetched = false;
  },

  ready() {
    this.$.nxcon.connect().then((user) => {
      this._connectedUserId = user && (user.id || user.uid || user.username);
      this._updateStorage();
    });
  },

  attached() {
    const rootNode = this.getRootNode();
    const host = rootNode != null ? rootNode.host : undefined;
    // the hosting element and its own id tell apart two tables of the same kind in one layout
    this._prefsHost = host ? [host.localName, host.id, this.id].filter(Boolean).join('.') : '';
  },

  /**
   * Documents currently rendered in the active results view (used for selection and actions).
   *
   * Resolution order:
   * 1. `view.items` when the view already exposes a plain array (e.g. data table, grid).
   * 2. Otherwise `view.$.list.items` when the view delegates to an internal `iron-list`.
   *
   * Right after navigation or refresh, `view` may exist while `$` / `$.list` are not ready yet, or
   * reading `items` can throw inside iron-list. Those cases return `[]` so observers and toolbars
   * do not break.
   */
  get items() {
    if (!this.view) {
      return [];
    }
    try {
      if (Array.isArray(this.view.items)) {
        return this.view.items;
      }
      if (this.view.$ && this.view.$.list) {
        const listItems = this.view.$.list.items;
        return Array.isArray(listItems) ? listItems : [];
      }
    } catch (e) {
      /* Unsafe read during attach/refresh; treat as no rows yet */
    }
    return [];
  },

  // `e?.detail?.value`, spelled out because the Designer catalog's analyzer cannot parse optional chaining.
  _eventDetailValue(e) {
    return e != null && e.detail != null ? e.detail.value : undefined;
  },

  // True when the current view has a `quickFilters` property (`this.view?.quickFilters !== undefined`).
  _viewHasQuickFilters() {
    return this.view != null && this.view.quickFilters !== undefined;
  },

  _handleUserQuickFilterToggle(e) {
    let eventFilters = this.quickFilters;
    if (Array.isArray(this._eventDetailValue(e))) {
      eventFilters = e.detail.value;
    } else if (Array.isArray(e != null && e.target != null ? e.target.quickFilters : undefined)) {
      eventFilters = e.target.quickFilters;
    }
    const filters = this._cloneQuickFilters(eventFilters);
    // Single clone suffices — assign shared reference where independent copies are not needed
    const requestId = this._nextQuickFiltersRequestId();
    this._setPendingQuickFilters(filters);

    // Keep provider/view in sync before fetching to avoid stale quick-filter state after navigation.
    if (this.nxProvider) {
      this.set('nxProvider.quickFilters', filters.slice());
    }
    if (this._viewHasQuickFilters()) {
      this.view.quickFilters = filters.slice();
    }

    this._scheduleQuickFilterFetch(requestId);
  },

  detached() {
    if (this.view) {
      // remember the scroll position so it can be restored when the user returns
      this._srSaveAnchor();
      this._srDisarmScrollTracking();
      this.unlisten(this.view, 'columns-changed', '_columnsChanged');
      this.unlisten(this.view, 'selected-items-changed', '_selectedItemsChanged');
      this.unlisten(this.view, 'settings-changed', '_saveViewSettings');
      this.unlisten(this.view, 'settings-scope-selected', '_onSettingsScopeSelected');
    }

    // flush pending debounced preference save BEFORE clearing the view
    if (this._prefsSaveDebouncer && this._prefsSaveDebouncer.flush) {
      this._prefsSaveDebouncer.flush();
    }
    if (this._docPrefsSaveDebouncer && this._docPrefsSaveDebouncer.flush) {
      this._docPrefsSaveDebouncer.flush();
    }

    // Flush apply debouncer
    if (this._applyDocPrefsDebouncer && this._applyDocPrefsDebouncer.flush) {
      this._applyDocPrefsDebouncer.flush();
    }

    this._clearPendingQuickFilters();

    this.columns = [];
    this.view = null;
  },

  _displayQuickFilters() {
    // XXX check previous view properties for compatibility
    return (
      this.view &&
      !this.view.handlesFiltering &&
      (this.view.hasAttribute('display-quick-filters') || this.displayQuickFilters)
    );
  },

  _displayDelegatedAction() {
    return this._displaySelectAll() || this._displaySort();
  },

  _displaySelectAll() {
    return (
      this.view && !this.view.handlesSelectAll && this.view.hasAttribute('selection-enabled') && hasSelectAllEnabled
    );
  },

  _displaySort() {
    // XXX check previous view properties for compatibility
    return this.view && !this.view.handlesSorting && (this.view.hasAttribute('display-sort') || this.displaySort);
  },

  _computeCountLabel() {
    // Fetch the property value from web-ui-properties.xml
    const isNumberFormattingEnabled =
      (Nuxeo && Nuxeo.UI && Nuxeo.UI.config && Nuxeo.UI.config.numberFormattingEnabled) || false;
    if (this.resultsCount < 0) {
      return this.i18n('results.heading.count.unknown');
    }
    if (isNumberFormattingEnabled) {
      const formattedCount = new Intl.NumberFormat().format(this.resultsCount);
      return this.i18n('results.heading.count', formattedCount);
    }
    return this.i18n('results.heading.count', this.resultsCount);
  },

  _sortOptions() {
    // XXX check previous view properties for compatibility
    return (this.view && this.view.sortOptions) || this.sortOptions;
  },

  _sortChanged() {
    if (this.sortSelected && this.nxProvider) {
      const sort = {};
      sort[this.sortSelected.field] = this.sortSelected.order;
      this._applyUserSort(sort);
      this.fetch();
    }
  },

  // Gives the page provider a sort chosen with the "Sort by" selector. With an Elements build that provides
  // Nuxeo.UserSort (ELEMENTS-2017), the sort is recorded as the user's, so Reset Layout in the table gives the provider
  // its sort from before back; an older build just gets the sort, as before.
  _applyUserSort(sort) {
    const userSort = Nuxeo.UserSort;
    if (userSort && typeof userSort.applyUserSort === 'function') {
      userSort.applyUserSort(this.nxProvider, sort);
    } else {
      this.nxProvider.sort = sort;
    }
  },

  _sortSelectedChanged(newSort, oldSort) {
    // do not trigger fetch results when sort options are being initialized, nor when Reset Layout puts them back
    if (newSort && oldSort && !this.__resettingSortSelection) {
      this._sortChanged();
    }
  },

  // The "Sort by" option sets of the results: their own, and those a view declares, which _sortOptions() still uses
  // for the view shown.
  _sortOptionSets() {
    const sets = [this.sortOptions];
    const views = (this.$.views && this.$.views.items) || [];
    views.forEach((view) => sets.push(view.sortOptions));
    return sets.filter((options, idx) => Array.isArray(options) && sets.indexOf(options) === idx);
  },

  // Remembers the order each "Sort by" option declares, before the user reverses it, so Reset Layout can restore it.
  _rememberSortOrders() {
    if (!this.__declaredSortOrders) {
      this.__declaredSortOrders = new WeakMap();
    }
    this._sortOptionSets().forEach((options) => {
      options.forEach((option) => {
        if (option && !this.__declaredSortOrders.has(option)) {
          this.__declaredSortOrders.set(option, option.order);
        }
      });
    });
  },

  // Puts the "Sort by" selector of the grid and list views back to its default option, with the order each option
  // declares, as on a fresh load: Reset Layout in the table already gave the results their default order
  // (ELEMENTS-2017). Every option set gets its declared orders back, including those of a grid or list view that is not
  // shown while the table is reset. Nothing is fetched.
  _resetSortSelection() {
    this._sortOptionSets().forEach((optionSet) => {
      optionSet.forEach((option) => {
        if (option && this.__declaredSortOrders && this.__declaredSortOrders.has(option)) {
          option.order = this.__declaredSortOrders.get(option);
        }
      });
    });
    // The view shown may have no options of its own, e.g. the table when the grid declares them: the selection is then
    // cleared, and the selector picks the default option again when it shows them.
    const options = this._sortOptions();
    const defaultOption = (Array.isArray(options) && options.find((option) => option && option.selected)) || null;
    this.__resettingSortSelection = true;
    try {
      // A selector already rendered selects the option again even when it shows it, so its order arrow follows too.
      const selector = this.shadowRoot.querySelector('nuxeo-sort-select');
      if (selector) {
        selector.selected = null;
        selector.selected = defaultOption;
      }
      this.sortSelected = defaultOption;
    } finally {
      this.__resettingSortSelection = false;
    }
  },

  _toggleSelectAll() {
    if (!this.view) {
      return;
    }
    if (this._excludedDocs === 0 && this.view.selectAllActive) {
      this.clearSelection();
    } else {
      this.selectAll();
    }
  },

  fetch() {
    this._fetched = true;
    return new Promise((resolve, error) => {
      this._fetchDebouncer = Debouncer.debounce(this._fetchDebouncer, timeOut.after(100), () => {
        if (this.view && typeof this.view.fetch === 'function') {
          this.view.fetch().then(resolve).catch(error);
        } else {
          resolve();
        }
      });
    });
  },

  reset() {
    if (this.view) {
      // Guard: only call reset if view exists and method is available.
      if (typeof this.view.reset === 'function') {
        this.view.reset();
      }
    }
  },

  // fetch after state restore, unless the first fetch is deferred to an explicit search
  _fetchOnViewInit() {
    if (!this.deferInitialFetch || this._fetched) {
      this.fetch();
    }
  },

  _viewChanged(view, oldView) {
    if (oldView) {
      // remember the current scroll position before swapping/tearing down the view,
      // and re-arm restore so a display-mode switch keeps the position
      this._srSaveAnchor(oldView);
      this._srDisarmScrollTracking();
      this._srRearmRestore();
      this._teardownView(oldView);
    }
    if (view) {
      this._setupView(view);
    }
  },

  _teardownView(oldView) {
    this.unlisten(oldView, 'columns-changed', '_columnsChanged');
    this.unlisten(oldView, 'selected-items-changed', '_selectedItemsChanged');
    this.unlisten(oldView, 'settings-changed', '_saveViewSettings');
    this.unlisten(oldView, 'settings-scope-selected', '_onSettingsScopeSelected');
    this.unlisten(oldView, 'items-changed', '_itemsChanged');
    this.unlisten(oldView, 'quick-filters-changed', '_handleViewQuickFiltersSync');
    this.unlisten(oldView, 'select-all-active-changed', '_selectAllActiveChanged');
    this.unlisten(oldView, '_excluded-items-changed', '_excludedDocsChanged');
    // Clear selection on the view being torn down so select-all state does not leak when
    // switching display modes (e.g. table → queue → table after leaving Search).
    if (typeof oldView.clearSelection === 'function') {
      oldView.clearSelection();
    }
    // we need to clear the selected items and selection (removes selection synchronization)
    if (this.selectedItems) {
      this.selectedItems = [];
    }
    this.selectAllActive = false;
  },

  _setupView(view) {
    // initialize columns
    this.set('columns', view.columns);
    if (Array.isArray(view.columns)) {
      this.listen(view, 'columns-changed', '_columnsChanged');
    }

    // restore settings
    this._restoreViewSettings(view);

    // restore selection
    if (this.selectedItems) {
      this.selectedItems = []; // NXP-23186: this line removes selection synchronization between view modes
      this.selectItems(this.selectedItems.slice());
    }
    // listen for columns, settings and selection changed
    this.listen(view, 'selected-items-changed', '_selectedItemsChanged');
    this.listen(view, 'settings-changed', '_saveViewSettings');
    this.listen(view, 'settings-scope-selected', '_onSettingsScopeSelected');
    this.listen(view, 'items-changed', '_itemsChanged');
    this.listen(view, 'quick-filters-changed', '_handleViewQuickFiltersSync');
    this.listen(view, 'select-all-active-changed', '_selectAllActiveChanged');
    this.listen(view, '_excluded-items-changed', '_excludedDocsChanged');
    view.nxProvider = this.nxProvider;
    // update view - now safe as reset/fetch have defensive checks
    // reset first
    this.reset();

    // restore quick filters after reset — single clone shared safely across provider and view
    const restoredQuickFilters = this._cloneQuickFilters(this.quickFilters);
    if (this.nxProvider) {
      this.set('nxProvider.quickFilters', restoredQuickFilters);
    }

    if (view.quickFilters !== undefined) {
      view.quickFilters = restoredQuickFilters.slice();
    }

    this._fetchOnViewInit();

    // keep the scroll anchor fresh while the user scrolls; the position is
    // re-applied once rows load (see `_itemsChanged` → `_srMaybeRestore`).
    // Guard against a stale deferred call after a fast view swap.
    afterNextRender(this, () => {
      if (this.view === view) {
        this._srArmScrollTracking(view);
      }
    });

    this.fire('search-results-view', { view, name: this.name });
  },

  _restoreViewSettings(view) {
    if (!this._settings) {
      return;
    }
    this.set('_settings.displayMode', this.displayMode);
    this.saveSettings();
    const settings = this._filterSettingsByCapabilities(view, this._settings[this.displayMode]);
    if (settings !== undefined) {
      this._restoreLocalSettings(view, settings);
    }
  },

  // Restores the browser copy of the settings. It may be older than the columns shared by the layout, so it is not
  // taken as a change of the columns shown by the user.
  _restoreLocalSettings(view, settings) {
    this.__restoringLocal = true;
    try {
      view.settings = settings;
    } finally {
      this.__restoringLocal = false;
    }
  },

  _selectAllChanged() {
    if (this.view && this.view.selectionEnabled) {
      this.view.selectAllEnabled = hasSelectAllEnabled;
    }
  },

  _selectAllActiveChanged() {
    this.selectAllActive = this.view.selectAllActive;
  },

  _updateViews() {
    let hasDisplayMode;
    this._displayModes = [];
    this.$.views.items.forEach((view) => {
      const name = view.getAttribute('name');
      const icon = view.getAttribute('icon');
      view.nxProvider = this.nxProvider;
      if (this._settings && view.settings) {
        const settings = this._filterSettingsByCapabilities(view, this._settings[name]);
        if (settings !== undefined) {
          this._restoreLocalSettings(view, settings);
        }
      }
      if (name === this.displayMode) {
        hasDisplayMode = true;
      }
      this.push('_displayModes', { name, icon });
    });
    // if current selected display mode is not available use the first one
    if (!hasDisplayMode) {
      this.displayMode = this._displayModes[0] && this._displayModes[0].name;
    }
  },

  _displayModeTitle(item) {
    return this.i18n(`displayModeButton.display.${item.name}`);
  },

  _isCurrentDisplayMode(item) {
    return item.name === this.displayMode;
  },

  _toggleDisplayMode(e) {
    this.displayMode = e.model.item.name;
  },

  _refreshAndFetch() {
    if (this.view) {
      this.view.reset();
      this.fetch();
    }
  },

  _updateStorage() {
    const userId =
      (this.$.nxcon.user && this.$.nxcon.user.id) ||
      (this.$.nxcon.user && this.$.nxcon.user.uid) ||
      (this.$.nxcon.user != null ? this.$.nxcon.user.username : undefined);
    if (userId && this.name) {
      this._localStorageName = `${userId}-nuxeo-results-${this.name}`;
    }
  },

  _updateActionContext() {
    /* Always publish the base action context so slots receive a model even during
     * the timing window where items are not ready yet; only resolve items once
     * one of the supported data paths is available to avoid flicker.
     *
     * Note: During view initialization, this.items may temporarily return [] even when
     * hasList is true (iron-list not fully ready). This is acceptable because:
     * 1. The observer watches view.* and will fire again when items become available
     * 2. We listen to 'items-changed' event which fires when items are ready (line 581)
     * 3. The temporary [] is quickly replaced, and actions/toolbar update naturally
     */
    try {
      const hasItems = this.view && Array.isArray(this.view.items);
      const hasList = this.view && this.view.$ && this.view.$.list;

      const actionContext = {
        baseUrl: this.$.nxcon.url,
        displayMode: this.displayMode,
        nxProvider: this.nxProvider,
        selectedItems: this.selectedItems,
        columns: this.columns,
        document: this.document,
        selection: this.view && this.view.selectAllActive ? this.view : this.selectedItems,
      };

      if (hasItems || hasList) {
        actionContext.items = this.items;
      }

      this.actionContext = actionContext;
    } catch (e) {
      /* Observer must not throw or selection toolbar stops updating for the rest of the session */
    }
  },

  _clearSelectedItems() {
    this.clearSelection();
  },

  initializeSettings() {
    this._settings = {};
  },

  // Filters persisted view settings so that only capabilities enabled on the view are restored.
  // This prevents saved layout (column visibility, width/resize, order) from overriding the
  // template-declared layout when the corresponding capability is disabled on the view
  // (`settings-enabled`, `column-resize-enabled`, `column-reorder-enabled`).
  _filterSettingsByCapabilities(view, settings) {
    if (!settings) {
      return settings;
    }
    // Only nuxeo-data-table exposes column capability flags; other views (e.g. grid) restore as-is.
    if ((view != null ? view.localName : undefined) !== 'nuxeo-data-table') {
      return settings;
    }
    // Without the settings panel capability, do not restore any persisted layout;
    // the template-declared layout must win.
    if (!view.settingsEnabled) {
      return undefined;
    }
    const resizeEnabled = !!view.columnResizeEnabled;
    const reorderEnabled = !!view.columnReorderEnabled;
    if (resizeEnabled && reorderEnabled) {
      return settings;
    }
    const filtered = this._deepClone(settings);
    if (filtered.columns) {
      Object.keys(filtered.columns).forEach((key) => {
        const column = filtered.columns[key];
        if (!column) {
          return;
        }
        if (!resizeEnabled) {
          delete column.width;
          delete column.resized;
        }
        if (!reorderEnabled) {
          delete column.order;
        }
      });
    }
    return filtered;
  },

  restoreSettings() {
    // XXX _isRestoring is a control flag to prevent restoring from triggering a save (see WEBUI-581)
    this._isRestoring = true;
    if (this._settings && this.name) {
      if (this._settings.displayMode && this._settings.displayMode.length > 0) {
        this.displayMode = this._settings.displayMode;
      }
      if (this._settings[this.displayMode] && this.view) {
        const settings = this._filterSettingsByCapabilities(this.view, this._settings[this.displayMode]);
        if (settings !== undefined) {
          this.view.settings = settings;
        }
      }
    }
    this._isRestoring = false;
  },

  saveSettings() {
    if (this.name && this._localStorageName) {
      this.$.prefStorage.save();
    }
  },

  _columnsChanged(e) {
    this.columns = e.target.columns;
  },

  _selectedItemsChanged() {
    this.selectedItems = [];
    this.set('selectedItems', this.view.selectedItems);
  },

  _refreshDisplay(e) {
    this.refresh();
    // keep compatibility with previous behavior, as we don't need it for select all
    if (this.selectedItems && this.selectedItems.length > 0 && !this.selectAllActive) {
      const tmp = this.selectedItems.slice();
      this.selectedItems = [];
      if (e.detail.focusIndex || e.detail.focusIndex === 0) {
        this.selectItems(tmp);
        if (e.detail.focusIndex > -1 && this.view.focusOnIndexIfNotVisible) {
          this.view.focusOnIndexIfNotVisible(e.detail.focusIndex);
        }
      }
    }
  },

  get size() {
    return this.view.size;
  },

  selectAll() {
    this.view.selectAll();
  },

  clearSelection() {
    this._excludedDocs = -1;
    this.selectAllActive = false;
    // Guard: only call view method if view is ready.
    if (this.view && typeof this.view.clearSelection === 'function') {
      this.view.clearSelection();
    }
  },

  selectItems(items) {
    this.clearSelection();
    // Guard: only call view methods if view is ready.
    if (this.view && typeof this.view.selectItems === 'function') {
      this.view.selectItems(items);
    }
    if (this.view && typeof this.view.notifyResize === 'function') {
      this.view.notifyResize();
    }
  },

  refresh() {
    this.view.notifyResize();
  },

  _saveViewSettings(e) {
    // Reset Layout, in the layout settings dialog of the table, also gave the results their default order: put the
    // "Sort by" selector back too. The settings the reset left are then saved as for any other change (ELEMENTS-2017).
    if (e && e.detail && e.detail.source === 'reset-layout') {
      this._resetSortSelection();
    }
    // The settings, and where they go, are taken now: the backend saves below run after a delay, by when the view, the
    // display mode or the results shown may have changed (WEBUI-2178).
    const { settings } = this.view;
    const { displayMode } = this;
    if (settings && !this._isRestoring) {
      this.set('_settings.displayMode', displayMode);
      this.saveSettings();

      const isSettingsView = displayMode === 'table';

      // ---- doc level (content views) ----
      if (isSettingsView && this.document && this.document.path) {
        // Snapshot the context now: the view may restore another document's prefs before the debounce fires
        const layoutKey = this._layoutPrefsKey;
        const documentOnly = Boolean(layoutKey) && this._settingsScope === 'document';
        const docKey = this._getDocResultsPrefsKey();
        const docPath = this.document.path;
        const storageName = this._localStorageName;
        const scopeVersion = this._getScopeVersion(docPath, docKey);
        const settings = this._deepClone(this.view.settings);
        // what this save stores for the document, remembered as the latest table settings there (WEBUI-2178)
        const destination = this._docPrefsDestination(docPath, docKey);
        const docSettings = documentOnly ? this._markDocumentOnly(settings) : settings;
        this._rememberLatestTableSettings(destination, docSettings);
        // what the table shows now, for this document: later changes the table does not report are compared with it
        this.__reportedView = { destination, settings: JSON.stringify(settings) };
        const isShown = () => !!this.document && this.document.path === docPath;
        this._trackShownVisibility(docPath, settings);
        this._debounceSaveTo('_docPrefsSaveDebouncer', destination, () => {
          const visibilityChanged = this.__visibilityChanged === docPath;
          this.__visibilityChanged = null;
          // Save to backend (primary): for this document only when the user chose so, otherwise shared by the layout
          if (layoutKey && this._getScopeVersion(docPath, docKey) !== scopeVersion) {
            // the user changed where column changes apply since then, which saved the columns shown at that time
            return;
          }
          let save;
          if (documentOnly) {
            save = this.saveDocPrefs(docPath, docKey, docSettings);
          } else if (layoutKey) {
            // the columns shown are shared by the layout; width, order, sort and filters stay with this document
            const shared = this._visibilityOnly(settings);
            const shareColumns = visibilityChanged && this._sharedPrefsChanged(layoutKey, shared);
            save = Promise.all([
              shareColumns ? this.saveLayoutPrefs(layoutKey, shared) : null,
              this.saveDocPrefs(docPath, docKey, settings),
            ]);
          } else {
            save = this.saveDocPrefs(docPath, docKey, settings);
          }
          save
            .then(() => {
              this._columnSettingsSaved();
              // Sync to localStorage on success (fallback cache)
              this._syncTableSettings(storageName, settings, destination, docSettings, isShown());
            })
            .catch((error) => {
              // eslint-disable-next-line no-console
              console.warn('Failed to save document results preferences to backend, syncing to localStorage only', {
                path: docPath,
                key: layoutKey || docKey,
                error,
              });
              // Fallback: save to localStorage even if backend fails. The local copy is kept per document (`name`),
              // so with layout scope a failed save applies to this document only, until a later save succeeds.
              this._syncTableSettings(storageName, settings, destination, docSettings, isShown());
              this._notifyColumnSettingsSaveFailed();
            });
        });
        return;
      }

      // ---- global level (search providers) ----
      if (isSettingsView && this._shouldUseGlobalPrefs) {
        const providerName = this._getProviderName(this.nxProvider);
        const destination = this._globalPrefsDestination(providerName);
        const isShown = () => this._getProviderName(this.nxProvider) === providerName;
        this._rememberLatestTableSettings(destination, settings);
        this._debounceSaveTo('_prefsSaveDebouncer', destination, () => {
          // Save to backend (primary)
          this.saveGlobalResultsPrefs(settings, providerName)
            .then(() => {
              // Sync to localStorage on success (fallback cache)
              this._syncLocalTableSettings(destination, settings, isShown());
            })
            .catch((error) => {
              // eslint-disable-next-line no-console
              console.warn('Failed to save global results preferences to backend, syncing to localStorage only', error);
              // Fallback: save to localStorage even if backend fails
              this._syncLocalTableSettings(destination, settings, isShown());
            });
        });
        return;
      }

      // ---- localStorage only (anonymous users, no backend prefs available) ----
      // This branch runs when neither doc nor global prefs are applicable
      this.set(`_settings.${displayMode}`, settings);
      this.saveSettings();
    }
  },

  // Only a change of the columns shown is shared: a resize, reorder, sort or filter is not. It is told by comparing with
  // what was shown for this document; otherwise it is not known what the user changed.
  _trackShownVisibility(docPath, settings) {
    if (this.__restoringLocal) {
      // the restored settings replace a change still to be saved, which is then not shared either
      this.__visibilityChanged = null;
      return;
    }
    const visibility = JSON.stringify(this._visibilityOnly(settings));
    const shown = this.__shownVisibility;
    if (shown != null && shown.path === docPath && shown.value !== visibility) {
      // kept with the document, so a save for another one queued meanwhile doesn't take it as its own change
      this.__visibilityChanged = docPath;
    }
    this.__shownVisibility = { path: docPath, value: visibility };
  },

  // Keeps a browser copy of the table settings for the document they were changed on.
  // If the user has already moved to another document, that document's copy is left alone.
  // Not when the table changed there since the save (`saved` is what it stored): the save of that change updates the
  // copy. Nor when the same copy now holds another document, shown by the same results since (WEBUI-2178).
  _syncTableSettings(storageName, settings, destination, saved, stillShown) {
    if (destination && !this._isLatestTableSettings(destination, saved)) {
      return;
    }
    if (storageName === this._localStorageName) {
      if (stillShown === false) {
        return;
      }
      this.set('_settings.table', settings);
      this.saveSettings();
      return;
    }
    if (!storageName) {
      return;
    }
    try {
      const stored = JSON.parse(window.localStorage.getItem(storageName)) || {};
      stored.table = settings;
      window.localStorage.setItem(storageName, JSON.stringify(stored));
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('Failed to sync results preferences to localStorage', { key: storageName, error });
    }
  },

  // Tells the user once that column changes were not saved to the server, rather than on every change while it fails.
  _notifyColumnSettingsSaveFailed() {
    if (this.__columnSettingsSaveFailed) {
      return;
    }
    this.__columnSettingsSaveFailed = true;
    this.notify({ message: this.i18n('results.columnSettings.saveFailed') });
  },

  // A successful save ends a failure streak, so the next failure is reported again.
  _columnSettingsSaved() {
    this.__columnSettingsSaveFailed = false;
  },

  // Where table settings are saved: a document preference, or the global preference of a page provider (WEBUI-2178).
  _docPrefsDestination(docPath, key) {
    return `doc\n${docPath}\n${key}`;
  },

  _globalPrefsDestination(providerName) {
    return `provider\n${providerName}`;
  },

  // Remembers the table settings last reported for a destination, so a save to it that ends after a newer change can
  // tell it is outdated (WEBUI-2178).
  _rememberLatestTableSettings(destination, settings) {
    if (!this.__latestTableSettings) {
      this.__latestTableSettings = {};
    }
    this.__latestTableSettings[destination] = JSON.stringify(settings);
  },

  // Whether table settings saved to a destination still are the latest the table reported for it. A save that ends
  // after a newer change there must not apply its older settings to the table again, as that would undo the change,
  // e.g. a Reset Layout; changes saved elsewhere, e.g. to another document, do not count (WEBUI-2178).
  _isLatestTableSettings(destination, settings) {
    const latest = this.__latestTableSettings && this.__latestTableSettings[destination];
    return latest === undefined || latest === JSON.stringify(settings);
  },

  // Keeps the local copy of the table settings in step with a backend save, as long as the results still show where the
  // settings were saved and the table did not change there since: the save of that change updates the copy
  // (WEBUI-2178).
  _syncLocalTableSettings(destination, settings, stillShown) {
    if (!stillShown || !this._isLatestTableSettings(destination, settings)) {
      return;
    }
    this.set('_settings.table', settings);
    this.saveSettings();
  },

  _providerChanged(provider, oldProvider) {
    if (oldProvider) {
      this.unlisten(oldProvider, 'loading-changed', '_loadingChanged');
    }
    if (provider) {
      this.listen(provider, 'loading-changed', '_loadingChanged');
      this._setLoading(provider.loading);
    }
  },

  _loadingChanged() {
    this._setLoading(this.nxProvider.loading);
  },

  _showResultsCount() {
    return this.nxProvider && this.resultsCount;
  },

  _itemsChanged(e) {
    if (this.nxProvider && e.detail.value) {
      this.resultsCount = this.nxProvider.resultsCount;
      /**
       * XXX - set the resultsCount to be used when selectAll is active, because paginable views don't know the total
       * number of results, only the ones in the loaded pages
       */
      this.$.toolbar._resultsCount = this.resultsCount - this._excludedDocs;
    }
    // rows (re)loaded — restore the remembered scroll position if one is pending
    this._srMaybeRestore();
  },

  _handleViewQuickFiltersSync(e) {
    let incomingFilters;
    if (Array.isArray(this._eventDetailValue(e))) {
      incomingFilters = this._cloneQuickFilters(e.detail.value);
    } else if (this.nxProvider && Array.isArray(this.nxProvider.quickFilters)) {
      incomingFilters = this._cloneQuickFilters(this.nxProvider.quickFilters);
    }

    if (!incomingFilters) {
      return;
    }

    if (
      this._quickFiltersDirty &&
      !this._quickFiltersEqual(incomingFilters, this._pendingQuickFilters || this.quickFilters)
    ) {
      const pendingFilters = this._cloneQuickFilters(this._pendingQuickFilters || this.quickFilters);
      this.quickFilters = pendingFilters;
      if (this.nxProvider) {
        this.set('nxProvider.quickFilters', pendingFilters.slice());
      }
      if (this._viewHasQuickFilters()) {
        this.view.quickFilters = pendingFilters.slice();
      }
      this._scheduleQuickFilterFetch(this._quickFiltersRequestId);
      return;
    }

    this.quickFilters = incomingFilters;
    if (this._quickFiltersDirty && this._quickFiltersEqual(incomingFilters, this._pendingQuickFilters)) {
      this._clearPendingQuickFilters();
    }
  },

  _nextQuickFiltersRequestId() {
    this._quickFiltersRequestId = (this._quickFiltersRequestId || 0) + 1;
    return this._quickFiltersRequestId;
  },

  _setPendingQuickFilters(filters) {
    this.quickFilters = filters;
    this._pendingQuickFilters = filters.slice();
    this._quickFiltersDirty = true;
  },

  _clearPendingQuickFilters() {
    this._quickFiltersDirty = false;
    this._pendingQuickFilters = null;
  },

  _scheduleQuickFilterFetch(requestId) {
    this._quickFilterDebouncer = Debouncer.debounce(this._quickFilterDebouncer, timeOut.after(50), () => {
      this.fetch()
        .then(() => this._finalizeQuickFilterSync(requestId))
        .catch(() => this._finalizeQuickFilterSync(requestId));
    });
  },

  _finalizeQuickFilterSync(requestId) {
    if (!this._quickFiltersDirty || requestId !== this._quickFiltersRequestId) {
      return;
    }

    if (this._quickFiltersEqual(this.quickFilters, this._pendingQuickFilters)) {
      this._clearPendingQuickFilters();
    }
  },

  _cloneQuickFilters(filters) {
    if (!Array.isArray(filters)) {
      return [];
    }
    return filters.slice();
  },

  _quickFiltersEqual(a, b) {
    // Quick filters are always flat arrays of strings; JSON.stringify is safe here.
    // If filter entries ever become objects, switch to a deep-equality comparison.
    return JSON.stringify(Array.isArray(a) ? a : []) === JSON.stringify(Array.isArray(b) ? b : []);
  },

  _enforcePendingQuickFilters() {
    // Re-entrancy guard: setting this.quickFilters below re-triggers this observer via Polymer
    if (this._enforcingPending) return;
    if (!this._quickFiltersDirty || !this._pendingQuickFilters) {
      return;
    }

    if (this._quickFiltersEqual(this.quickFilters, this._pendingQuickFilters)) {
      return;
    }

    this._enforcingPending = true;
    try {
      const pendingFilters = this._cloneQuickFilters(this._pendingQuickFilters);
      this.quickFilters = pendingFilters;
      if (this.nxProvider) {
        this.set('nxProvider.quickFilters', pendingFilters.slice());
      }
      if (this._viewHasQuickFilters()) {
        this.view.quickFilters = pendingFilters.slice();
      }
    } finally {
      this._enforcingPending = false;
    }
  },

  _isChecked(selectAllActive, _excludedDocs) {
    return selectAllActive && _excludedDocs === 0;
  },

  _excludedDocsChanged(e) {
    if (typeof e.detail.value === 'number' && !Number.isNaN(e.detail.value)) {
      this._excludedDocs = e.detail.value;
    }
    if (Array.isArray(e.detail.value)) {
      this._excludedDocs = e.detail.value.length;
    }
    this.$.toolbar._resultsCount = this.resultsCount - this._excludedDocs;
  },

  _getProviderName(nxProvider) {
    return nxProvider && (nxProvider.provider || (nxProvider.getAttribute && nxProvider.getAttribute('provider')));
  },

  _getUserId() {
    return this._connectedUserId || null;
  },

  _cacheKey(userId, providerName) {
    return `${userId}::${providerName}`;
  },

  _docCacheKey(userId, docPath, prefKey) {
    return `${userId}::${docPath}::${prefKey}`;
  },

  // ------------------------------
  // Preference plumbing (generic)
  // ------------------------------

  // Returns Accept headers allowing both JSON (preferred) and legacy text/plain preference responses.
  _prefAcceptHeaders() {
    return { accept: 'application/json,text/plain' };
  },

  // Parses a single preference value from the /me/preferences map (usually a JSON string) into an object.
  _parsePrefMapValue(value) {
    if (!value) return {};
    if (typeof value === 'object') return value;
    if (typeof value !== 'string') return {};
    const s = value.trim();
    if (!s) return {};

    try {
      // Decode HTML entities before parsing
      const textarea = document.createElement('textarea');
      textarea.innerHTML = s;
      const decoded = textarea.value;
      const parsed = JSON.parse(decoded);
      return parsed;
    } catch (e) {
      /* Stored preference values are user data and may predate the current format; fall back to defaults */
    }
    return {};
  },

  // Creates a JSON-safe deep copy of an object to avoid mutating cached/shared preference references.
  // Deliberately not structuredClone (sonar javascript:S7784): the clone is persisted as JSON to the
  // preference store, and the `{}` fallback below would turn a DataCloneError into a silent write of
  // empty preferences, discarding the user's saved column layout instead of surfacing an error.
  _deepClone(obj) {
    try {
      return JSON.parse(JSON.stringify(obj || {}));
    } catch (e) {
      return {};
    }
  },

  // Applies preferences to view by either clearing to defaults or applying saved settings.
  // Note: view.settings is a JS getter/setter, not a Polymer property, so we handle empty case explicitly.
  // `fromDefaults`: the settings are the table defaults (with the columns shown by the layout), applied in place of the
  // reset to defaults below, so filters and the sort are cleared as that reset does.
  _applyPrefsToView(view, prefs, { fromDefaults = false } = {}) {
    if (!view) {
      return;
    }

    this._isRestoring = true;
    try {
      const newSettings = this._deepClone(prefs || {});
      const isEmpty = Object.keys(newSettings).length === 0;

      if (isEmpty && view.columns) {
        // Clear settings by resetting each column to its original defaults
        // This approach is future-proof: to add support for new customizable column properties,
        // just update the two sections marked with "EXTEND HERE" below.

        this._rememberDeclaredWidths(view);

        /**
         * Returns the default value for a given column property.
         *
         * EXTEND HERE: When adding support for new customizable column properties
         * (e.g., minWidth, maxWidth, align), add a new case statement below.
         */
        const getDefaultValue = (column, idx, prop) => {
          switch (prop) {
            case 'hidden':
              return column.hiddenBack || false;
            case 'order':
              return idx;
            case 'width':
              return column._declaredWidth || null;
            case 'filterValue':
              return '';
            default:
              return null;
          }
        };

        /**
         * EXTEND HERE: If adding support for new customizable properties,
         * add the property name to this array (e.g., 'minWidth', 'align').
         */
        const customizableProps = ['hidden', 'order', 'width', 'filterValue'];

        // Reset all customizable properties to their defaults
        view.columns.forEach((column, idx) => {
          customizableProps.forEach((prop) => {
            const defaultValue = getDefaultValue(column, idx, prop);
            if (column[prop] !== defaultValue) {
              view.set(`columns.${idx}.${prop}`, defaultValue);
            }
          });
        });

        // Clear sort order
        if (view.sortOrder && view.sortOrder.length > 0) {
          view.sortOrder = [];
        }

        // A table reused from a folder that opted in must not keep saving filters/sort here (ELEMENTS-2112)
        if (view.persistQuerySettings) {
          view.persistQuerySettings = false;
        }
      } else {
        if (fromDefaults && view.columns) {
          view.columns.forEach((column, idx) => {
            const key = column.field || `col-${idx}`;
            if (
              column.filterValue &&
              !(newSettings.columns && newSettings.columns[key] && newSettings.columns[key].filterValue)
            ) {
              view.set(`columns.${idx}.filterValue`, '');
            }
          });
        }
        // Apply settings via the setter
        view.settings = newSettings;
        if (fromDefaults && view.sortOrder && view.sortOrder.length > 0) {
          view.sortOrder = [];
        }
      }
    } finally {
      this._isRestoring = false;
    }
  },

  // Remembers each column's layout-declared width (from the `width` attribute), captured once.
  _rememberDeclaredWidths(view) {
    (view.columns || []).forEach((column) => {
      if (
        column != null &&
        column._declaredWidth === undefined &&
        typeof column.hasAttribute === 'function' &&
        typeof column.getAttribute === 'function' &&
        column.hasAttribute('width')
      ) {
        const declaredWidth = column.getAttribute('width');
        if (declaredWidth) {
          column._declaredWidth = declaredWidth;
        }
      }
    });
  },

  // Debounces preference-saving calls (e.g., while the user is resizing/reordering columns).
  _debounceSave(debouncerField, fn, wait = 300) {
    this[debouncerField] = Debouncer.debounce(this[debouncerField], timeOut.after(wait), fn);
  },

  // Debounces a save to one destination (a document preference or a page provider): a save still waiting for another
  // destination, e.g. the document shown before, is sent at once instead of being replaced (WEBUI-2178).
  _debounceSaveTo(debouncerField, destination, fn) {
    if (!this.__saveDestinations) {
      this.__saveDestinations = {};
    }
    const pending = this[debouncerField];
    if (pending && pending.isActive() && this.__saveDestinations[debouncerField] !== destination) {
      pending.flush();
    }
    this.__saveDestinations[debouncerField] = destination;
    this._debounceSave(debouncerField, fn);
  },

  // Runs the requests made with the preferences resource one after the other, reads and saves alike. A request on that
  // resource aborts the one still on its way, and takes the path the resource has when it is sent, so two at once could
  // lose a save or send it to the wrong document. Saves therefore also reach the backend in the order they were made. A
  // request starts at once when none is on its way (WEBUI-2178).
  _queuePreferencesRequest(request) {
    const previous = this.__preferencesRequest;
    const current = previous ? previous.then(request) : request();
    const settled = current.then(
      () => {},
      () => {},
    );
    this.__preferencesRequest = settled;
    settled.then(() => {
      if (this.__preferencesRequest === settled) {
        this.__preferencesRequest = null;
      }
    });
    return current;
  },

  // ------------------------------
  // Global prefs (/me/preferences) - ONLY for search providers
  // ------------------------------

  // Configures the nuxeo-resource instance to GET the full global preferences map from /me/preferences.
  _configureAllGlobalPreferencesResource() {
    this.$.preferences.path = '/me/preferences';
    this.$.preferences.params = null;
    this.$.preferences.enrichers = {};
    this.$.preferences.headers = this._prefAcceptHeaders();
    this.$.preferences.data = null;
  },

  // Fetches all global preferences once from the server and returns the raw preferences map { key: value, ... }.
  async _getAllGlobalPreferences() {
    try {
      const raw = await this._queuePreferencesRequest(() => {
        this._configureAllGlobalPreferencesResource();
        this.$.preferences.contentType = 'application/json';
        return this.$.preferences.get();
      });
      return (raw && raw.preferences) || {};
    } catch (error) {
      console.error('[nuxeo-results] Failed to fetch global preferences', error);
      // the endpoint is missing (older platform) or forbidden: that won't change during the session, so keep it
      if (error && (error.status === 404 || error.status === 403)) {
        return {};
      }
      const unavailable = {}; // ← graceful degradation: retried by the next load
      __unavailablePrefsMaps.add(unavailable);
      return unavailable;
    }
  },

  // Returns a cached in-flight promise for GET /me/preferences so multiple loads share one request per session.
  // A failed request is not kept, so the next load retries it.
  async _getAllGlobalPreferencesOnce() {
    if (!__allGlobalPrefsPromise) {
      __allGlobalPrefsPromise = this._getAllGlobalPreferences();
    }
    const promise = __allGlobalPrefsPromise;
    try {
      const prefsMap = await promise;
      if (this._isUnavailablePrefsMap(prefsMap) && __allGlobalPrefsPromise === promise) {
        __allGlobalPrefsPromise = null;
      }
      return prefsMap;
    } catch (e) {
      __allGlobalPrefsPromise = null;
      throw e;
    }
  },

  // Whether a preferences map stands in for a failed GET /me/preferences, and so must not be cached.
  _isUnavailablePrefsMap(prefsMap) {
    return __unavailablePrefsMaps.has(prefsMap);
  },

  // Configures the nuxeo-resource instance to PUT a single global preference key at /me/preferences/<key>.
  _configureGlobalPreferencesResource(prefKey) {
    this.$.preferences.path = `/me/preferences/${encodeURIComponent(prefKey)}`;
    this.$.preferences.params = null;
    this.$.preferences.enrichers = {};
    this.$.preferences.headers = this._prefAcceptHeaders();
    this.$.preferences.data = null;
  },

  // Saves (PUT) a single global preference object under /me/preferences/<key> using a text/plain JSON payload.
  async _putGlobalPreference(prefKey, obj) {
    const payload = JSON.stringify(obj || {});
    await this._queuePreferencesRequest(() => {
      this._configureGlobalPreferencesResource(prefKey);
      this.$.preferences.contentType = 'text/plain';
      this.$.preferences.data = payload;
      return this.$.preferences.put();
    });
  },

  // Loads global preferences for the current provider from the /me/preferences map and caches them per user+provider.
  async _loadGlobalPrefs(enabled, nxProvider, connectedUserId) {
    // never use global prefs when we are in document context (browse/collections)
    if (this.document && this.document.path) {
      this.globalPrefs = {};
      return;
    }

    if (!enabled) {
      this.globalPrefs = {};
      return;
    }

    const providerName = this._getProviderName(nxProvider);
    if (!providerName) {
      this.globalPrefs = {};
      return;
    }

    const userId = connectedUserId || this._getUserId();
    if (!userId) {
      this.globalPrefs = {};
      return;
    }

    const cacheKey = this._cacheKey(userId, providerName);

    if (__globalPrefsCache.has(cacheKey)) {
      this.globalPrefs = __globalPrefsCache.get(cacheKey);
      return;
    }

    try {
      const prefsMap = await this._getAllGlobalPreferencesOnce();

      // preferences could not be fetched: use the defaults now, without caching them, so the next load retries
      if (this._isUnavailablePrefsMap(prefsMap)) {
        this.globalPrefs = {};
        return;
      }

      if (!Object.hasOwn(prefsMap, providerName)) {
        const empty = {};
        __globalPrefsCache.set(cacheKey, empty);
        this.globalPrefs = empty;
        return;
      }
      const parsed = this._parsePrefMapValue(prefsMap[providerName]);
      __globalPrefsCache.set(cacheKey, parsed);
      this.globalPrefs = parsed;
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('Failed to load global results preferences, falling back to defaults', {
        provider: providerName,
        error,
      });
      this.globalPrefs = {};
    }
  },

  // Persists global results prefs (PUT) for the given page provider name, by default the current provider's, and updates
  // the in-session cache, and the state when they still apply to the table shown.
  async saveGlobalResultsPrefs(prefsObj, providerName = this._getProviderName(this.nxProvider)) {
    if (!providerName) {
      throw new Error('Cannot save global results prefs: missing nxProvider.provider');
    }

    const userId = this._getUserId();
    if (!userId) {
      throw new Error('Cannot save global results prefs: missing user id');
    }

    const cloned = this._deepClone(prefsObj);

    await this._putGlobalPreference(providerName, cloned);

    const cacheKey = this._cacheKey(userId, providerName);
    __globalPrefsCache.set(cacheKey, cloned);
    // the table gets them again only while they are its latest settings, for the provider it shows (WEBUI-2178)
    if (
      this._isLatestTableSettings(this._globalPrefsDestination(providerName), cloned) &&
      providerName === this._getProviderName(this.nxProvider)
    ) {
      this.globalPrefs = cloned;
    }
  },

  // Applies global prefs to the table view only (avoids applying to other display modes).
  _applyGlobalPrefs(enabled, prefs, view, displayMode) {
    // never apply global prefs when we are in document context
    if (this.document && this.document.path) {
      return;
    }
    if (!enabled || displayMode !== 'table') {
      return;
    }

    if (!view) {
      return;
    }

    // Fallback chain: backend prefs → localStorage → table defaults
    let settingsToApply;

    // 1. Primary: backend prefs (from globalPrefs property)
    if (prefs && Object.keys(prefs).length > 0) {
      settingsToApply = prefs;
    }
    // 2. Fallback: localStorage (synced copy)
    else if (this._settings && this._settings[displayMode]) {
      settingsToApply = this._settings[displayMode];
    }
    // 3. Final fallback: table defaults (do nothing, let view use its defaults)
    else {
      return;
    }

    const filteredSettings = this._filterSettingsByCapabilities(view, settingsToApply);
    if (filteredSettings === undefined) {
      return;
    }

    this._applyPrefsToView(view, filteredSettings);
  },

  // ------------------------------
  // Doc prefs (/path/.../@preferences) - ONLY for document context
  // ------------------------------

  // Configures the nuxeo-resource instance to PUT doc-level preferences to /path/<docPath>/@preferences.
  // The path is left unencoded on purpose: the Nuxeo JS client percent-encodes the whole request path
  // when it builds the URL, so encoding it here would double-encode names holding a space or any other
  // reserved character (`My Content` -> `My%2520Content`), which the server resolves to a missing document.
  _configureDocPreferencesResource(docPath) {
    const normalized = docPath.startsWith('/') ? docPath.substring(1) : docPath;
    this.$.preferences.path = `/path/${normalized}/@preferences`;
    this.$.preferences.params = null;
    this.$.preferences.enrichers = {};
    this.$.preferences.headers = { accept: 'application/json' };
    this.$.preferences.data = null;
  },

  // Saves (PUT) one doc preference key by sending a userPreferences payload to /path/<docPath>/@preferences.
  async _putDocPreference(docPath, key, obj) {
    const prefs = {};
    // store as JSON string so it matches enricher map format (string -> parse)
    prefs[key] = JSON.stringify(obj || {});

    await this._queuePreferencesRequest(() => {
      this._configureDocPreferencesResource(docPath);
      this.$.preferences.contentType = 'application/json';
      this.$.preferences.data = {
        'entity-type': 'userPreferences',
        preferences: prefs,
      };
      return this.$.preferences.put();
    });
  },

  // Persists doc-level results prefs (PUT) and updates the in-session cache, and the state when they still apply to the
  // table shown, so the UI reflects it immediately.
  async saveDocPrefs(docPath, key, value) {
    if (!docPath) {
      throw new Error('Cannot save doc prefs: missing docPath');
    }
    if (!key) {
      throw new Error('Cannot save doc prefs: missing key');
    }
    const userId = this._getUserId();
    if (!userId) {
      throw new Error('Cannot save doc prefs: missing user id');
    }

    const cloned = this._deepClone(value);
    const cacheKey = this._docCacheKey(userId, docPath, key);

    await this._queueDocWrite(cacheKey, () => this._putDocPreference(docPath, key, cloned));

    // update in-session cache
    __docPrefsCache.set(cacheKey, cloned);
    // Only apply to the view if the user has not moved to another document, nor changed the columns, meanwhile, and
    // while they are the latest settings the table reported for that document (WEBUI-2178). Another display mode (e.g.
    // grid) has no columns to compare: the saved ones are applied when the table shows again.
    const otherMode = Boolean(this.displayMode) && this.displayMode !== 'table';
    const destination = this._docPrefsDestination(docPath, key);
    const changedSince = !otherMode && this._viewChangedSince(cloned) && this._viewChangedSinceReported(destination);
    const shownPath = this.document && this.document.path;
    if (this._isLatestTableSettings(destination, cloned) && (!shownPath || shownPath === docPath) && !changedSince) {
      this.docPrefs = cloned;
    }
  },

  // Whether the table settings differ from saved ones (the "This document only" mark aside). Column changes in the
  // open settings dialog count, as the table shows them at once.
  _viewChangedSince(saved) {
    if (!this.view || !this.view.settings) {
      return false;
    }
    const comparable = (settings) => JSON.stringify({ ...settings, scope: undefined });
    return comparable(saved) !== comparable(this._deepClone(this.view.settings));
  },

  // Whether the columns the table shows were changed for this document since the table last reported its settings, e.g.
  // in the open settings dialog: changes it reports are told apart by `_isLatestTableSettings`. When the table last
  // reported them for another document, what it shows was not changed for this one, e.g. it showed that document
  // meanwhile, so a save for this document still applies (WEBUI-2178).
  _viewChangedSinceReported(destination) {
    const reported = this.__reportedView;
    if (!reported) {
      return true;
    }
    if (reported.destination !== destination) {
      return false;
    }
    return JSON.stringify(this._deepClone(this.view.settings)) !== reported.settings;
  },

  // Persists the columns shown by every document with the same layout (PUT /me/preferences/<key>), and caches them.
  // The table is updated by the save of the document's own settings that goes with it.
  async saveLayoutPrefs(key, value) {
    if (!key) {
      throw new Error('Cannot save layout prefs: missing key');
    }
    const userId = this._getUserId();
    if (!userId) {
      throw new Error('Cannot save layout prefs: missing user id');
    }

    const cloned = this._visibilityOnly(value);
    const cacheKey = this._cacheKey(userId, key);
    // remembered while the request is pending, so a change back to the stored columns is still written after it
    const json = JSON.stringify(cloned);
    this.__queuedLayoutPrefs = this.__queuedLayoutPrefs || new Map();
    this.__queuedLayoutPrefs.set(cacheKey, json);
    try {
      await this._putGlobalPreference(key, cloned);
      __globalPrefsCache.set(cacheKey, cloned);
    } finally {
      if (this.__queuedLayoutPrefs.get(cacheKey) === json) {
        this.__queuedLayoutPrefs.delete(cacheKey);
      }
    }
  },

  // Returns the stable preference key used to store/retrieve results table prefs on a document.
  _getDocResultsPrefsKey() {
    // Use this.name as primary identifier (includes context like -trashed suffix)
    // Fall back to document.uid if name not available
    const docId = this.name || (this.document && this.document.uid) || 'nuxeo-results';
    return `documentPrefs.${docId}`;
  },

  // Extracts and parses doc prefs from the userPreferences document enricher (no additional HTTP call).
  _getDocPrefsFromEnricher(doc, prefKey) {
    const prefsMap =
      doc &&
      doc.contextParameters &&
      doc.contextParameters.userPreferences &&
      doc.contextParameters.userPreferences.preferences;

    if (!prefsMap || typeof prefsMap !== 'object') {
      return null;
    }

    const rawValue = prefsMap[prefKey];
    if (!rawValue) {
      return null;
    }

    if (typeof rawValue === 'string') {
      try {
        // Decode HTML entities before parsing
        const textarea = document.createElement('textarea');
        textarea.innerHTML = rawValue;
        const decoded = textarea.value;

        const parsed = JSON.parse(decoded);
        return parsed;
      } catch (e) {
        /* Stored preference values are user data and may predate the current format; fall back to defaults */
      }
    }

    if (typeof rawValue === 'object') {
      return rawValue;
    }

    return null;
  },

  // Loads table prefs for a document context:
  // 1. the document's own prefs, when the user chose "This document only" for it;
  // 2. otherwise the document's own width, order, sort and filters, with the columns shown by every document of the
  //    same layout when there are any yet;
  // 3. the defaults for whatever the document has not saved.
  // `keepShown`, when given, tells whether the table must keep what it shows once the shared columns are loaded.
  _loadDocPrefs(enabled, document, connectedUserId, layoutPrefsKey, keepShown) {
    // Invalidate any in-flight layout prefs load started for a previous document or layout
    this.__docPrefsLoadId = (this.__docPrefsLoadId || 0) + 1;
    this.__docPrefsPending = false;
    // Reset state and trigger observer with empty prefs first
    this.__hasBackendDocPrefs = false;
    this.docPrefs = {};
    this._settingsScope = 'all';

    if (!enabled || !document || !document.path) {
      return undefined;
    }

    // wait for the layout to be resolved on attach, so the prefs are not loaded under the wrong key first
    if (layoutPrefsKey === undefined && this._prefsHost === undefined) {
      return undefined;
    }

    const userId = connectedUserId || this._getUserId();
    if (!userId) {
      return undefined;
    }

    if (!layoutPrefsKey) {
      this._loadDocumentPrefs(document, userId);
      return undefined;
    }

    const ownPrefs = this._getDocumentPrefs(document, userId);
    if (this._isDocumentOnly(ownPrefs)) {
      this._settingsScope = 'document';
      this.docPrefs = ownPrefs;
      this.__hasBackendDocPrefs = true;
      return undefined;
    }

    const cacheKey = this._cacheKey(userId, layoutPrefsKey);
    if (__globalPrefsCache.has(cacheKey)) {
      this._useLayoutPrefs(__globalPrefsCache.get(cacheKey), document, userId);
      return undefined;
    }

    const loadId = this.__docPrefsLoadId;
    // apply nothing until the shared prefs are known, so other columns don't show briefly first
    this.__docPrefsPending = true;
    return this._getAllGlobalPreferencesOnce()
      .then((prefsMap) => {
        // A save completed while the GET was pending holds newer prefs than this response
        if (__globalPrefsCache.has(cacheKey)) {
          return __globalPrefsCache.get(cacheKey);
        }
        // preferences could not be fetched: fall back to the document prefs without caching, so the next load retries
        if (this._isUnavailablePrefsMap(prefsMap)) {
          return {};
        }
        const prefs = Object.hasOwn(prefsMap, layoutPrefsKey) ? this._parsePrefMapValue(prefsMap[layoutPrefsKey]) : {};
        __globalPrefsCache.set(cacheKey, prefs);
        return prefs;
      })
      .catch((error) => {
        // eslint-disable-next-line no-console
        console.warn('Failed to load layout results preferences, falling back to document preferences', {
          key: layoutPrefsKey,
          error,
        });
        return __globalPrefsCache.get(cacheKey) || {};
      })
      .then((prefs) => {
        if (loadId === this.__docPrefsLoadId) {
          this.__docPrefsPending = false;
          if (keepShown != null && keepShown()) {
            // the user changed the columns while they were loading: keep them, to be saved when the dialog closes
            return;
          }
          this._useLayoutPrefs(prefs, document, userId);
          this._applyDocPrefs(true, this.docPrefs, this.view);
        }
      });
  },

  // Uses the document's own prefs with the columns shown by the layout, or the document's own prefs alone when the
  // layout has none yet.
  _useLayoutPrefs(prefs, document, userId) {
    const shared = this._visibilityOnly(prefs);
    if (Object.keys(shared).length > 0) {
      this.docPrefs = this._withSharedColumns(this._getDocumentPrefs(document, userId), shared);
      this.__hasBackendDocPrefs = true;
      return;
    }
    this._loadDocumentPrefs(document, userId);
  },

  // Loads the document's own prefs from the in-session cache or from the document enricher.
  _loadDocumentPrefs(document, userId) {
    const cached = __docPrefsCache.has(this._docCacheKey(userId, document.path, this._getDocResultsPrefsKey()));
    const prefs = this._getDocumentPrefs(document, userId);
    if (prefs) {
      this.docPrefs = prefs;
      // Mark that we have backend prefs: always when read from the document, only if not empty when cached
      this.__hasBackendDocPrefs = !cached || Object.keys(prefs).length > 0;
    }
  },

  // Returns the document's own prefs from the in-session cache or from the document enricher, or null.
  _getDocumentPrefs(document, userId) {
    const prefKey = this._getDocResultsPrefsKey();
    const cacheKey = this._docCacheKey(userId, document.path, prefKey);

    if (__docPrefsCache.has(cacheKey)) {
      return __docPrefsCache.get(cacheKey);
    }

    // read from document enricher if present
    const enricherPrefs = this._getDocPrefsFromEnricher(document, prefKey);
    if (enricherPrefs) {
      __docPrefsCache.set(cacheKey, enricherPrefs);
    }
    return enricherPrefs;
  },

  // Prefs saved for one document only are marked, so they are told apart from prefs saved per document before
  // prefs were shared by the layout.
  _markDocumentOnly(settings) {
    return { ...settings, scope: 'document' };
  },

  _isDocumentOnly(prefs) {
    return Boolean(prefs) && prefs.scope === 'document';
  },

  // Shows the "Apply column changes to" choice in the column settings, when the view supports it.
  // It is offered only when column settings are shared by the layout.
  _updateViewSettingsScope(view, layoutPrefsKey, scope) {
    if (!view || !('settingsScope' in view)) {
      return;
    }
    view.settingsScopeEnabled = Boolean(layoutPrefsKey);
    view.settingsScope = scope || 'all';
  },

  // Counts the user's scope changes per document, so saves queued before a change can tell they are out of date.
  _getScopeVersion(docPath, docKey) {
    return (this.__scopeVersions && this.__scopeVersions.get(`${docPath}|${docKey}`)) || 0;
  },

  _bumpScopeVersion(docPath, docKey) {
    this.__scopeVersions = this.__scopeVersions || new Map();
    this.__scopeVersions.set(`${docPath}|${docKey}`, this._getScopeVersion(docPath, docKey) + 1);
  },

  // The user chose where column changes apply, in the column settings.
  _onSettingsScopeSelected(e) {
    const scope = e.detail != null ? e.detail.scope : undefined;
    if (!this._layoutPrefsKey || !this.document || !this.document.path || !this.view || scope === this._settingsScope) {
      return;
    }
    const docPath = this.document.path;
    const docKey = this._getDocResultsPrefsKey();
    const previousScope = this._settingsScope;
    const previousLocal = this._settings != null ? this._settings.table : undefined;
    this._settingsScope = scope;
    // The choice wins over what started before it: queued saves for this document and loads still in progress
    this._bumpScopeVersion(docPath, docKey);
    this.__docPrefsLoadId = (this.__docPrefsLoadId || 0) + 1;
    this.__docPrefsPending = false;
    const version = this._getScopeVersion(docPath, docKey);
    // a newer choice for this document wins over what this one still has to do
    const isLatest = () => this._getScopeVersion(docPath, docKey) === version;
    const userId = this._getUserId();
    const shownAtChoice = this._deepClone(this.view.settings);
    let save;
    if (scope === 'document') {
      // keep the current columns for this document only
      const documentOnly = this._markDocumentOnly(this._deepClone(this.view.settings));
      this._rememberLatestTableSettings(this._docPrefsDestination(docPath, docKey), documentOnly);
      save = this.saveDocPrefs(docPath, docKey, documentOnly);
    } else {
      // show the columns shared by the layout again; the document keeps its own width, order, sort and filters
      if (this._settings) {
        // the browser copy holds this document's own columns: drop it so they cannot come back
        this.set('_settings.table', null);
        this.saveSettings();
      }
      // With column changes pending in the open dialog, keep what is shown: closing it saves those columns for all
      // documents of the type. Otherwise show the shared columns again once saved. The dialog and the table are
      // checked again then, as the user may have changed a column meanwhile, and even closed the dialog.
      const source = e.composedPath != null ? e.composedPath()[0] : undefined;
      if (e.detail && e.detail.pendingChanges) {
        // the columns shown when the dialog closes are shared, even if the change is undone meanwhile
        this.__visibilityChanged = docPath;
      }
      const shown = this._deepClone(this.view.settings);
      const keepShown = () =>
        Boolean((e.detail && e.detail.pendingChanges) || (source && source.pendingChanges)) ||
        this._viewChangedSince(shown);
      this._rememberLatestTableSettings(this._docPrefsDestination(docPath, docKey), shown);
      save = this.saveDocPrefs(docPath, docKey, shown).then(() => {
        if (!keepShown() && isLatest() && this.document && this.document.path === docPath) {
          this._loadDocPrefs(true, this.document, this._connectedUserId, this._layoutPrefsKey, keepShown);
        }
      });
    }
    save
      .then(() => this._columnSettingsSaved())
      .catch((error) => {
        // eslint-disable-next-line no-console
        console.warn('Failed to save where column changes apply', { path: docPath, scope, error });
        // The choice was not saved: go back to the previous one, so the screen matches what is stored. Not when a newer
        // choice was made since, nor when the columns were changed since or a newer save is queued: that save stores the
        // columns with this choice, so keeping it keeps the screen and what is stored in step.
        const newerSave =
          this.__docPrefsWrites != null && this.__docPrefsWrites.has(this._docCacheKey(userId, docPath, docKey));
        if (
          isLatest() &&
          this.document &&
          this.document.path === docPath &&
          !newerSave &&
          !this._viewChangedSince(shownAtChoice)
        ) {
          this._settingsScope = previousScope;
          // saves made with the failed choice, still waiting, must not store it
          this._bumpScopeVersion(docPath, docKey);
          if (this._settings && previousLocal !== undefined) {
            this.set('_settings.table', previousLocal);
            this.saveSettings();
          }
          if (previousScope !== 'document') {
            // picking the choice stopped the shared columns from loading: load them again
            this._loadDocPrefs(true, this.document, this._connectedUserId, this._layoutPrefsKey);
          }
        }
        this._notifyColumnSettingsSaveFailed();
      });
  },

  // Runs writes to the same document preference one after another, so an older write never lands after a newer one.
  async _queueDocWrite(cacheKey, write) {
    this.__docPrefsWrites = this.__docPrefsWrites || new Map();
    const previous = this.__docPrefsWrites.get(cacheKey) || Promise.resolve();
    const next = previous.catch(() => {}).then(write);
    this.__docPrefsWrites.set(cacheKey, next);
    try {
      await next;
    } finally {
      if (this.__docPrefsWrites.get(cacheKey) === next) {
        this.__docPrefsWrites.delete(cacheKey);
      }
    }
  },

  // Only which columns are shown is shared by the layout; width, order, sort and filters stay with each document.
  _visibilityOnly(settings) {
    const columns = {};
    Object.entries((settings && settings.columns) || {}).forEach(([key, column]) => {
      if (column) {
        columns[key] = { hidden: Boolean(column.hidden) };
      }
    });
    return Object.keys(columns).length > 0 ? { columns } : {};
  },

  _isVisibilityOnly(settings) {
    return (
      Object.keys(settings || {}).join() === 'columns' &&
      Object.values(settings.columns || {}).every((column) => Object.keys(column || {}).join() === 'hidden')
    );
  },

  // The document's own prefs with the columns shown by the layout. Without own prefs, the columns shown are kept
  // alone, to be applied over the table defaults (see `_applyDocPrefsImpl`).
  _withSharedColumns(own, shared) {
    if (!own || Object.keys(own).length === 0) {
      return this._deepClone(shared);
    }
    const settings = this._deepClone(own);
    delete settings.scope;
    Object.entries(shared.columns || {}).forEach(([key, column]) => {
      settings.columns = settings.columns || {};
      settings.columns[key] = { ...settings.columns[key], hidden: column.hidden };
    });
    return settings;
  },

  // The table's default columns, as restored when there are no prefs (see `_applyPrefsToView`).
  _defaultSettings(view) {
    this._rememberDeclaredWidths(view);
    const columns = {};
    (view.columns || []).forEach((column, idx) => {
      columns[column.field || `col-${idx}`] = {
        hidden: column.hiddenBack || false,
        order: idx,
        width: column._declaredWidth || null,
        resized: false,
      };
    });
    return { columns };
  },

  // Whether the shared columns differ from the latest ones stored or being stored, so unchanged columns aren't written
  // again.
  _sharedPrefsChanged(layoutKey, shared) {
    const cacheKey = this._cacheKey(this._getUserId(), layoutKey);
    const queued = this.__queuedLayoutPrefs != null ? this.__queuedLayoutPrefs.get(cacheKey) : undefined;
    if (queued !== undefined) {
      return queued !== JSON.stringify(shared);
    }
    const cached = __globalPrefsCache.get(cacheKey);
    return !cached || JSON.stringify(cached) !== JSON.stringify(shared);
  },

  _applyDocPrefs(enabled, prefs, view) {
    // Debounce to prevent multiple rapid observer calls
    this._applyDocPrefsDebouncer = Debouncer.debounce(this._applyDocPrefsDebouncer, timeOut.after(25), () => {
      this._applyDocPrefsImpl(enabled, prefs, view);
    });
  },

  _applyDocPrefsImpl(enabled, prefs, view) {
    if (!enabled || !view || this.__docPrefsPending) {
      return;
    }

    // Fallback chain: backend prefs → localStorage → table defaults
    let settingsToApply;

    if (prefs && Object.keys(prefs).length > 0) {
      settingsToApply = prefs;
      this.__hasBackendDocPrefs = true;
    } else if (this._settings && this._settings[this.displayMode]) {
      // Only use localStorage if we never had backend prefs
      settingsToApply = this.__hasBackendDocPrefs ? {} : this._settings[this.displayMode];
    } else {
      settingsToApply = {};
    }

    const filteredSettings = this._filterSettingsByCapabilities(view, settingsToApply);
    if (filteredSettings === undefined) {
      return;
    }

    let settings = filteredSettings;
    let fromDefaults = false;
    if (view.columns && this._isVisibilityOnly(filteredSettings)) {
      ({ settings, fromDefaults } = this._withLocalColumns(view, filteredSettings));
    }
    const path = this.document != null ? this.document.path : undefined;
    const before = JSON.stringify(this._visibilityOnly(view.settings));
    this._applyPrefsToView(view, settings, { fromDefaults });
    this._keepShownVisibility(view, path, before);
  },

  // Only the columns shown by the layout, as the document has no prefs of its own on the server: they are shown with the
  // document's browser copy when there is one, otherwise with the table defaults.
  _withLocalColumns(view, shared) {
    const local = this._settings != null ? this._settings[this.displayMode] : undefined;
    const hasLocal = Boolean(local) && Object.keys(local).length > 0;
    const localSettings = hasLocal && this._filterSettingsByCapabilities(view, local);
    return {
      settings: this._withSharedColumns(localSettings || this._defaultSettings(view), shared),
      fromDefaults: !localSettings,
    };
  },

  // What a later save compares with, to tell whether the user changed the columns shown. Applying the columns already
  // shown for this document (e.g. once a save is stored) keeps it, so a change still to be saved is not forgotten.
  // A view without columns (e.g. the grid) shows none, so it leaves it as is.
  _keepShownVisibility(view, path, before) {
    const value = JSON.stringify(this._visibilityOnly(view.settings));
    const shownPath = this.__shownVisibility != null ? this.__shownVisibility.path : undefined;
    if (view.columns && (shownPath !== path || value !== before)) {
      this.__shownVisibility = { path, value };
    }
  },
  // -------------------------
  // Mode decision functions
  // -------------------------

  // Doc prefs are used for any browse/document context (including Collections), regardless of provider presence.
  _computeShouldUseDocPrefs(document) {
    return Boolean(document && document.path);
  },

  // Layout-scoped prefs are keyed by `prefsLayout` when set, otherwise by the document type and the table hosting
  // them, so every document of a type shares them while distinct tables (e.g. the trash listing) keep their own.
  // An empty key means the prefs are stored on the document itself; `undefined` means the host is not resolved yet.
  _computeLayoutPrefsKey(prefsScope, prefsLayout, document, prefsHost) {
    if (prefsScope === 'document') {
      return '';
    }
    if (prefsLayout) {
      return `layoutPrefs.${prefsLayout}`;
    }
    if (prefsHost === undefined) {
      return undefined;
    }
    const type = document != null ? document.type : undefined;
    if (!type) {
      return '';
    }
    return prefsHost ? `layoutPrefs.${type}.${prefsHost}` : `layoutPrefs.${type}`;
  },

  // Global prefs are ONLY for non-document contexts (e.g. search pages), so require "no document".
  _computeShouldUseGlobalPrefs(document, nxProvider) {
    if (document && document.path) {
      return false;
    }
    return Boolean(this._getProviderName(nxProvider));
  },

  _connectedUserChanged(newUserId, oldUserId) {
    // Clear cached promises and prefs when user changes (logout/login, impersonation, etc.)
    if (newUserId !== oldUserId && oldUserId) {
      if (__allGlobalPrefsPromise || __globalPrefsCache.size > 0 || __docPrefsCache.size > 0) {
        // eslint-disable-next-line no-console
        console.debug('[nuxeo-results] Clearing preference caches due to user change:', {
          from: oldUserId,
          to: newUserId,
        });
        __allGlobalPrefsPromise = null;
        __globalPrefsCache.clear();
        __docPrefsCache.clear();
      }
    }
  },
});
