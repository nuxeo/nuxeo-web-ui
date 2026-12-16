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

import '@nuxeo/nuxeo-ui-elements/nuxeo-data-grid/nuxeo-data-grid.js';
import '@nuxeo/nuxeo-ui-elements/nuxeo-data-table/iron-data-table.js';
import '@nuxeo/nuxeo-ui-elements/widgets/nuxeo-date.js';
import '@nuxeo/nuxeo-ui-elements/widgets/nuxeo-tag.js';
import '@nuxeo/nuxeo-ui-elements/widgets/nuxeo-user-tag.js';
import '../nuxeo-data-grid/nuxeo-document-grid-thumbnail.js';
import './nuxeo-results.js';
import { Polymer } from '@polymer/polymer/lib/legacy/polymer-fn.js';
import { html } from '@polymer/polymer/lib/utils/html-tag.js';
import { FormatBehavior } from '@nuxeo/nuxeo-ui-elements/nuxeo-format-behavior.js';
import { RoutingBehavior } from '@nuxeo/nuxeo-ui-elements/nuxeo-routing-behavior.js';
import { FiltersBehavior } from '@nuxeo/nuxeo-ui-elements/nuxeo-filters-behavior.js';

/**
`nuxeo-default-results`
@group Nuxeo UI
@element nuxeo-default-results
*/
Polymer({
  _template: html`
    <style include="nuxeo-styles">
      /*
       * WEBUI-2314: these floors size the view here - they win over the height nuxeo-results
       * computes - and cleared none of the 139px of chrome above them, so Collection and Favorites
       * overflowed by 119px with or without rows. See nuxeo-collapsible-document-page for why the
       * budget is aimed a few pixels short.
       */
      nuxeo-data-table,
      nuxeo-data-grid,
      nuxeo-data-list {
        /* Published here too, so nuxeo-results stops falling back to the theme's generic budget,
           which assumes less chrome than this layout has. */
        --nuxeo-results-view-height: calc(100vh - 248px - (var(--nuxeo-app-top, 0px) + var(--nuxeo-app-bottom, 0px)));
        min-height: calc(100vh - 248px - (var(--nuxeo-app-top, 0px) + var(--nuxeo-app-bottom, 0px)));
      }

      nuxeo-data-grid,
      nuxeo-data-list {
        display: block;
        position: relative;
      }

      .ellipsis {
        text-overflow: ellipsis;
        overflow: hidden;
        white-space: nowrap;
        display: block;
      }

      .capitalize {
        text-transform: capitalize;
      }
    </style>

    <nuxeo-results
      id="results"
      display-mode="table"
      prefs-scope="[[prefsScope]]"
      prefs-layout="[[prefsLayout]]"
      document="[[document]]"
      name="[[name]]"
      nx-provider="[[nxProvider]]"
      selected-items="{{selectedItems}}"
      view="{{view}}"
      display-quick-filters
    >
      <slot name="selectionActions" slot="selectionActions"></slot>

      <nuxeo-data-grid
        name="grid"
        icon="nuxeo:view-thumbnails"
        empty-label="[[emptyLabel]]"
        empty-label-when-filtered="[[emptyLabelWhenFiltered]]"
        selection-enabled
        last-index="[[_lastIndex]]"
      >
        <template>
          <nuxeo-document-grid-thumbnail
            class="grid-box"
            tabindex$="{{_computeTabAndLastIndex(index)}"
            selected$="{{selected}}"
            selected-items="[[selectedItems]]"
            index="[[index]]"
            doc="[[item]]"
            on-navigate="_navigate"
          >
          </nuxeo-document-grid-thumbnail>
        </template>
      </nuxeo-data-grid>

      <nuxeo-data-table
        name="table"
        icon="nuxeo:view-list"
        settings-enabled
        empty-label="[[emptyLabel]]"
        empty-label-when-filtered="[[emptyLabelWhenFiltered]]"
        selection-enabled
        column-resize-enabled
        column-reorder-enabled
        on-row-clicked="_navigate"
        caption-text="[[i18n('documentContentView.datatable.defaultResults.heading')]]"
      >
        <nuxeo-data-table-column
          name="[[i18n('documentContentView.datatable.header.title')]]"
          field="dc:title"
          sort-by="dc:title"
          flex="100"
        >
          <template>
            <nuxeo-document-thumbnail document="[[item]]"></nuxeo-document-thumbnail>
            <a class="title ellipsis" href$="[[urlFor(item)]]" on-tap="_navigateLink" data-index="[[index]]">
              [[item.title]]
            </a>
          </template>
        </nuxeo-data-table-column>
        <nuxeo-data-table-column name="[[i18n('documentContentView.datatable.header.type')]]" field="type" hidden>
          <template>
            <nuxeo-tag>[[formatDocType(item.type)]]</nuxeo-tag>
          </template>
        </nuxeo-data-table-column>
        <nuxeo-data-table-column
          name="[[i18n('documentContentView.datatable.header.modified')]]"
          field="dc:modified"
          sort-by="dc:modified"
          flex="50"
        >
          <template>
            <nuxeo-date datetime="[[item.properties.dc:modified]]"></nuxeo-date>
          </template>
        </nuxeo-data-table-column>
        <nuxeo-data-table-column
          name="[[i18n('documentContentView.datatable.header.lastContributor')]]"
          field="dc:lastContributor"
          sort-by="dc:lastContributor"
          flex="50"
        >
          <template>
            <nuxeo-user-tag user="[[item.properties.dc:lastContributor]]"></nuxeo-user-tag>
          </template>
        </nuxeo-data-table-column>
        <nuxeo-data-table-column
          name="[[i18n('documentContentView.datatable.header.state')]]"
          field="currentLifeCycleState"
          hidden
        >
          <template><span class="capitalize">[[formatLifecycleState(item.state)]]</span></template>
        </nuxeo-data-table-column>
        <nuxeo-data-table-column
          name="[[i18n('documentContentView.datatable.header.version')]]"
          field="versionLabel"
          hidden
        >
          <template> [[formatVersion(item)]] </template>
        </nuxeo-data-table-column>
        <nuxeo-data-table-column
          name="[[i18n('documentContentView.datatable.header.created')]]"
          field="dc:created"
          sort-by="dc:created"
          flex="50"
          hidden
        >
          <template>
            <nuxeo-date datetime="[[item.properties.dc:created]]"></nuxeo-date>
          </template>
        </nuxeo-data-table-column>
        <nuxeo-data-table-column
          name="[[i18n('documentContentView.datatable.header.author')]]"
          field="dc:creator"
          sort-by="dc:creator"
          hidden
        >
          <template>
            <nuxeo-user-tag user="[[item.properties.dc:creator]]"></nuxeo-user-tag>
          </template>
        </nuxeo-data-table-column>
        <nuxeo-data-table-column
          name="[[i18n('documentContentView.datatable.header.nature')]]"
          field="dc:nature"
          hidden
        >
          <template>
            <nuxeo-tag hidden$="[[!item.properties.dc:nature]]">
              [[formatDirectory(item.properties.dc:nature)]]
            </nuxeo-tag>
          </template>
        </nuxeo-data-table-column>
        <nuxeo-data-table-column
          name="[[i18n('documentContentView.datatable.header.coverage')]]"
          field="dc:coverage"
          hidden
        >
          <template>
            <nuxeo-tag hidden$="[[!item.properties.dc:coverage]]">
              [[formatDirectory(item.properties.dc:coverage)]]
            </nuxeo-tag>
          </template>
        </nuxeo-data-table-column>
        <nuxeo-data-table-column
          name="[[i18n('documentContentView.datatable.header.subjects')]]"
          field="dc:subjects"
          hidden
          flex="60"
        >
          <template>
            <template is="dom-repeat" items="[[item.properties.dc:subjects]]" as="subject">
              <nuxeo-tag>[[formatDirectory(subject)]]</nuxeo-tag>
            </template>
          </template>
        </nuxeo-data-table-column>
        <nuxeo-data-table-column name="[[i18n('documentContentView.datatable.header.flags')]]" flex="50" hidden>
          <template>
            <template is="dom-if" if="[[item.isRecord]]">
              <iron-icon id="retainIcon" icon="nuxeo:retain"></iron-icon>
              <nuxeo-tooltip for="retainIcon">[[i18n('documentContentView.datatable.flags.retention')]]</nuxeo-tooltip>
            </template>
            <template is="dom-if" if="[[item.hasLegalHold]]">
              <iron-icon id="legalHoldIcon" icon="nuxeo:hold"></iron-icon>
              <nuxeo-tooltip for="legalHoldIcon">
                [[i18n('documentContentView.datatable.flags.legalHold')]]
              </nuxeo-tooltip>
            </template>
            <template is="dom-if" if="[[isFavorite(item)]]">
              <iron-icon id="favorite" icon="nuxeo:favorites"></iron-icon>
              <nuxeo-tooltip for="favorite"> [[i18n('documentContentView.datatable.flags.favorite')]] </nuxeo-tooltip>
            </template>
            <template is="dom-if" if="[[_contentStoredInColdStorage(item)]]">
              <iron-icon id="coldStorage" icon="nuxeo:coldstorage"></iron-icon>
              <nuxeo-tooltip for="coldStorage">
                [[i18n('documentContentView.datatable.flags.coldStorage')]]
              </nuxeo-tooltip>
            </template>
          </template>
        </nuxeo-data-table-column>
      </nuxeo-data-table>
    </nuxeo-results>
  `,

  is: 'nuxeo-default-results',
  behaviors: [RoutingBehavior, FormatBehavior, FiltersBehavior],

  properties: {
    /**
     * Where the columns shown are kept: `layout` (default) lets the user choose, in the column settings, between this
     * document only (the default) and every document of the type; `document` keeps them per document, without the
     * choice. Width, order, sort and filters are always per document. Passed to `nuxeo-results`.
     */
    prefsScope: {
      type: String,
      value: 'layout',
    },
    /**
     * Shares table preferences across document types using the same key (e.g. a layout block). Passed to
     * `nuxeo-results`.
     */
    prefsLayout: String,
    nxProvider: Object,

    name: String,
    document: Object,

    selectedItems: {
      type: Array,
      notify: true,
    },

    view: {
      type: Object,
      notify: true,
    },

    _lastIndex: {
      type: Number,
      value: 0,
    },

    emptyLabel: String,
    emptyLabelWhenFiltered: String,
  },

  _refreshAndFetch() {
    this.$.results._refreshAndFetch();
  },

  get items() {
    if (this.shadowRoot) {
      return this.shadowRoot.querySelector('#results').items;
    }
    return null;
  },

  _navigate(e) {
    this.fire('navigate', { doc: (e.model || e.detail).item, index: (e.model || e.detail).index });
    e.stopPropagation();
  },

  _navigateLink(e) {
    e.detail = { item: this.items[e.target.dataIndex], index: e.target.dataIndex };
    this._navigate(e);
  },

  _contentStoredInColdStorage(doc) {
    return this.hasFacet(doc, 'ColdStorage') && doc.properties && doc.properties['coldstorage:coldContent'];
  },

  _computeTabAndLastIndex(index) {
    const tabindex = index + 1;
    this._lastIndex = this.nxProvider.resultsCount;
    return tabindex.toString();
  },
});
