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

import { RoutingBehavior } from '@nuxeo/nuxeo-ui-elements/nuxeo-routing-behavior.js';
import { I18nBehavior } from '@nuxeo/nuxeo-ui-elements/nuxeo-i18n-behavior.js';
import '@nuxeo/nuxeo-elements/nuxeo-resource.js';
import '@nuxeo/nuxeo-ui-elements/widgets/nuxeo-date.js';
import '@nuxeo/nuxeo-ui-elements/widgets/nuxeo-user-tag.js';
import { Polymer } from '@polymer/polymer/lib/legacy/polymer-fn.js';
import { html } from '@polymer/polymer/lib/utils/html-tag.js';

// Principals the platform creates internally and never stores in the user directory.
// Resolving one via /user/<name> always 404s and makes the server log a WARN for every
// call, which floods server.log (WEBUI-2309), so we never ask the server for them.
const INTERNAL_PRINCIPALS = new Set(['system']);

/**
`nuxeo-document-activity`
@group Nuxeo UI
@element nuxeo-document-activity
*/
Polymer({
  _template: html`
    <style>
      .row {
        @apply --layout-horizontal;
      }

      .value {
        margin: 0 4px 7px;
      }

      .datetime {
        opacity: 0.7;
        margin-left: 3px;
      }
    </style>

    <nuxeo-resource id="user" path="/user"></nuxeo-resource>

    <template is="dom-repeat" items="[[activities]]">
      <div class="row">
        <nuxeo-user-tag
          user="[[_resolvedPrincipal(item.principalName, _principalEntities, _principalsLoading)]]"
          max-characters="15"
        ></nuxeo-user-tag>
        <div class="value">
          <span>[[_activity(item)]]</span>
          <nuxeo-date class="datetime" datetime="[[item.eventDate]]" format="relative"></nuxeo-date>
        </div>
      </div>
    </template>
  `,

  is: 'nuxeo-document-activity',
  behaviors: [I18nBehavior, RoutingBehavior],

  properties: {
    document: {
      type: Object,
      observer: '_documentChanged',
    },

    activities: {
      type: Array,
      value: [],
    },

    _principalEntities: {
      type: Object,
      value: () => {
        return {};
      },
    },
    _principalsLoading: {
      type: Boolean,
      value: false,
    },
    _principalsRequestId: {
      type: Number,
      value: 0,
    },
  },

  observers: ['_fetchPrincipals(activities)'],

  _fetchPrincipals(activities) {
    if (!(activities && activities.length)) {
      // Bump the request id so any in-flight resolve is invalidated and cannot
      // repopulate the entities map after this reset.
      this._principalsRequestId += 1;
      this._principalEntities = {};
      this._principalsLoading = false;
      return undefined;
    }
    const requestId = ++this._principalsRequestId;
    this._principalsLoading = true;
    // Serialize invocations: the observer can re-fire while a previous fetch is still in
    // flight, and every lookup mutates the `path` of a single shared <nuxeo-resource>
    // (this.$.user). Chaining runs sequentially prevents concurrent path mutation and
    // in-flight request aborts on that shared element.
    const run = () => this._resolvePrincipals(activities, requestId);
    const previous = this._principalsChain || Promise.resolve();
    this._principalsChain = previous.catch(() => {}).then(run);
    return this._principalsChain;
  },

  async _resolvePrincipals(activities, requestId) {
    const entities = {};
    const seen = new Set();
    for (const activity of activities) {
      const principal = activity.principalName;
      if (principal && typeof principal === 'string' && !seen.has(principal)) {
        seen.add(principal);
        entities[principal] = await this._resolveUser(principal);
      }
    }
    if (requestId !== this._principalsRequestId) return;
    this._principalEntities = entities;
    this._principalsLoading = false;
  },

  /**
   * Resolves a principal name to a user entity, or returns the raw name when it cannot be
   * resolved, which is what the template renders as-is.
   */
  async _resolveUser(name) {
    if (INTERNAL_PRINCIPALS.has(name)) {
      // Never resolvable: skip the request entirely and display the raw name.
      return name;
    }
    try {
      // The client encodes the request path itself; encoding here too sends %2540 for '@' (WEBUI-2467).
      this.$.user.path = `/user/${name}`;
      return await this.$.user.get();
    } catch (error) {
      if (error.status !== 404) {
        console.warn(`Unexpected error resolving user "${name}":`, error);
      }
      return name; // fallback: keep raw username for deleted users
    }
  },

  _resolvedPrincipal(principalName, entities, loading) {
    if (loading) return null;
    return (entities && entities[principalName]) || principalName;
  },

  _activity(event) {
    return this.i18n(
      `activity.${event.extended && event.extended.clientReason ? event.extended.clientReason : event.eventId}`,
    );
  },

  _documentChanged() {
    if (this.document && this.document.contextParameters && this.document.contextParameters.audit) {
      this.activities = this._gatherDuplicatedActivities(this.document.contextParameters.audit);
    }
  },

  /**
   * Returns a copy of the given array with "repeated" gathered
   */
  _gatherDuplicatedActivities(original) {
    const activities = original.slice();
    for (let i = 0; i < activities.length - 1; i++) {
      for (let j = i + 1; j < activities.length; j++) {
        if (this._areGatherableActivities(activities[i], activities[j])) {
          activities.splice(j, 1);
          j--; // After remove duplicated element, decrease j to keep same index
        }
      }
    }
    return activities;
  },

  /**
   * Checks if two given activities are "gatherable".
   * Activities are gatharable if they are both "download", have the same author
   * and have less than 24 hours between them.
   */
  _areGatherableActivities(a, b) {
    let delta = new Date(a.eventDate) - new Date(b.eventDate);
    delta = delta / 1000 / 60 / 60; // Converts ms to hours
    if (a && a.eventId === 'download' && a.extended && !a.extended.clientReason) {
      a.extended.clientReason = 'download';
    }
    if (b && b.eventId === 'download' && b.extended && !b.extended.clientReason) {
      b.extended.clientReason = 'download';
    }
    return !!(
      a.extended &&
      a.extended.clientReason &&
      b.extended &&
      b.extended.clientReason &&
      (a.extended.clientReason === 'view' || a.extended.clientReason === 'download') &&
      a.extended.clientReason === b.extended.clientReason &&
      a.principalName === b.principalName &&
      delta < 24
    );
  },
});
