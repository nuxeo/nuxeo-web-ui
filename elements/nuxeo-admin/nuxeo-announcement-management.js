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

import '@polymer/iron-form/iron-form.js';
import '@polymer/paper-button/paper-button.js';
import '@polymer/paper-toggle-button/paper-toggle-button.js';
import '@nuxeo/nuxeo-elements/nuxeo-element.js';
import '@nuxeo/nuxeo-elements/nuxeo-resource.js';
import { NotifyBehavior } from '@nuxeo/nuxeo-elements/nuxeo-notify-behavior.js';
import '@nuxeo/nuxeo-ui-elements/widgets/nuxeo-card.js';
import '@nuxeo/nuxeo-ui-elements/widgets/nuxeo-input.js';
import '@nuxeo/nuxeo-ui-elements/widgets/nuxeo-textarea.js';
import { mixinBehaviors } from '@polymer/polymer/lib/legacy/class.js';
import { html } from '@polymer/polymer/lib/utils/html-tag.js';
import { I18nBehavior } from '@nuxeo/nuxeo-ui-elements/nuxeo-i18n-behavior.js';
import '../nuxeo-app/nuxeo-page.js';
import {
  ANNOUNCEMENT_DIRECTORY,
  ANNOUNCEMENT_DIRECTORY_PATH,
  ANNOUNCEMENT_ENTRY_ID,
  ANNOUNCEMENT_ENTRY_PATH,
  ANNOUNCEMENT_MAX_LENGTH,
  ANNOUNCEMENT_UPDATED_EVENT,
  findAnnouncementEntry,
  sanitizeAnnouncementLink,
} from '../nuxeo-app/nuxeo-announcement.js';

/**
`nuxeo-announcement-management`

Administration screen letting an administrator turn the announcement banner on or off, edit its
message and attach an optional link. The value is shared by every user of the instance.

@group Nuxeo UI
@element nuxeo-announcement-management
*/
class AnnouncementManagement extends mixinBehaviors([I18nBehavior, NotifyBehavior], Nuxeo.Element) {
  static get template() {
    return html`
      <style include="nuxeo-styles">
        .field {
          margin-bottom: 1rem;
          max-width: 40rem;
        }

        .hint {
          color: var(--nuxeo-text-default, #3a3a54);
          font-size: 0.8rem;
          opacity: 0.7;
        }

        .counter {
          margin: -0.75rem 0 1rem;
          max-width: 40rem;
          text-align: right;
        }

        .buttons {
          display: flex;
          justify-content: flex-end;
        }
      </style>

      <nuxeo-resource id="announcement"></nuxeo-resource>

      <nuxeo-page>
        <div slot="header">
          <span class="flex">[[i18n('announcementManagement.heading')]]</span>
        </div>

        <nuxeo-card heading="[[i18n('announcementManagement.banner')]]">
          <iron-form id="form">
            <form>
              <div class="field">
                <paper-toggle-button id="enabled" checked="{{_entry.enabled}}" disabled$="[[_busy]]"
                  >[[i18n('announcementManagement.enabled')]]</paper-toggle-button
                >
                <div class="hint">[[i18n('announcementManagement.enabled.description')]]</div>
              </div>

              <nuxeo-textarea
                class="field"
                id="message"
                name="message"
                rows="3"
                label="[[i18n('announcementManagement.message')]]"
                value="{{_entry.message}}"
                required$="[[_entry.enabled]]"
                disabled$="[[_busy]]"
                invalid="[[_messageInvalid]]"
                error-message="[[_messageError]]"
              ></nuxeo-textarea>
              <!--
              nuxeo-textarea has no maxlength support, unlike the link fields below, so the limit is
              applied in _messageChanged and surfaced by this counter instead.
            -->
              <div class="hint counter">
                [[i18n('announcementManagement.message.counter', _messageLength, _maxLength)]]
              </div>

              <nuxeo-input
                class="field"
                id="linkUrl"
                name="linkUrl"
                type="url"
                label="[[i18n('announcementManagement.linkUrl')]]"
                placeholder="[[i18n('announcementManagement.linkUrl.placeholder')]]"
                maxlength="[[_maxLength]]"
                pattern="https?://.+"
                disabled$="[[_busy]]"
                error-message="[[i18n('announcementManagement.linkUrl.invalid')]]"
                value="{{_entry.linkUrl}}"
              ></nuxeo-input>

              <nuxeo-input
                class="field"
                id="linkLabel"
                name="linkLabel"
                label="[[i18n('announcementManagement.linkLabel')]]"
                placeholder="[[i18n('announcementBanner.moreDetails')]]"
                maxlength="[[_maxLength]]"
                disabled$="[[_busy]]"
                value="{{_entry.linkLabel}}"
              ></nuxeo-input>
            </form>
          </iron-form>

          <div class="buttons">
            <paper-button id="save" name="save" noink class="primary" disabled$="[[_busy]]" on-tap="_save"
              >[[i18n('command.save')]]</paper-button
            >
          </div>
        </nuxeo-card>
      </nuxeo-page>
    `;
  }

  static get is() {
    return 'nuxeo-announcement-management';
  }

  static get properties() {
    return {
      visible: {
        type: Boolean,
        value: false,
        observer: '_visibleChanged',
      },

      _entry: {
        type: Object,
        value: () => {
          return { enabled: false, message: '', linkUrl: '', linkLabel: '' };
        },
      },

      /** Whether the announcement already exists server side, which decides between POST and PUT. */
      _exists: {
        type: Boolean,
        value: false,
      },

      /**
       * True while the announcement is being loaded. The form is disabled until then: `_exists` is
       * not known yet, and a slow response would otherwise land on top of what the administrator has
       * already typed.
       */
      _loading: {
        type: Boolean,
        value: false,
      },

      /** True while a save is in flight, preventing a second save from aborting the first one. */
      _saving: {
        type: Boolean,
        value: false,
      },

      /**
       * True when the lookup failed for a reason other than a confirmed 404, which leaves `_exists`
       * unknown. Saving is blocked in that state: the entry may well exist, and POSTing the
       * reserved id would fail with a 409 instead of updating it.
       */
      _loadFailed: {
        type: Boolean,
        value: false,
      },

      _busy: {
        type: Boolean,
        computed: '_computeBusy(_loading, _saving, _loadFailed)',
      },

      _maxLength: {
        type: Number,
        readOnly: true,
        value: ANNOUNCEMENT_MAX_LENGTH,
      },

      _messageLength: {
        type: Number,
        value: 0,
      },

      _messageInvalid: {
        type: Boolean,
        value: false,
      },

      _messageError: {
        type: String,
        value: '',
      },
    };
  }

  static get observers() {
    return ['_messageChanged(_entry.message)'];
  }

  constructor() {
    super();
    this._requestId = 0;
  }

  /**
   * Cuts `message` to the directory column's capacity without splitting a surrogate pair. Slicing at
   * a raw UTF-16 index can land between the two halves of a supplementary character such as an emoji
   * and leave a lone surrogate, which renders and saves as a replacement character.
   */
  _truncate(message) {
    const cut = message.slice(0, ANNOUNCEMENT_MAX_LENGTH);
    // An unpaired trailing high surrogate reads back as its own value, since the low half it needs
    // in order to form a code point was removed by the cut. Drop it rather than store half a glyph.
    const last = cut.codePointAt(cut.length - 1);
    const orphaned = last >= 0xd800 && last <= 0xdbff;
    return orphaned ? cut.slice(0, -1) : cut;
  }

  _messageChanged(message) {
    if (typeof message === 'string' && message.length > ANNOUNCEMENT_MAX_LENGTH) {
      // `nuxeo-textarea` cannot carry a `maxlength`, so mirror here what the attribute does natively
      // on the link fields: the field never holds more than the directory column can store, which
      // also means turning the banner off is never blocked by a message that is too long.
      this.set('_entry.message', this._truncate(message));
      return;
    }
    this._messageLength = (message || '').length;
    if (this._messageInvalid) {
      this._clearMessageError();
    }
  }

  _visibleChanged(visible) {
    if (visible) {
      // Deliberately not awaited: a Polymer observer cannot return a promise. `void` marks it
      // ignored without attaching a handler, so rejection behaviour is exactly as it was.
      void this.refresh();
    } else {
      this._requestId += 1;
      this._loading = false;
    }
  }

  _computeBusy(loading, saving, loadFailed) {
    return loading || saving || loadFailed;
  }

  /**
   * Loads the current announcement.
   * @return {Promise} resolved once the form reflects the server state.
   */
  refresh() {
    if (this._saving) {
      return Promise.resolve();
    }
    const requestId = ++this._requestId;
    // Read the listing rather than the entry by id: an unsaved announcement then answers 200 with no
    // entries instead of a 404, which the server logs as a WARN with a full stack trace on each visit.
    this.$.announcement.path = ANNOUNCEMENT_DIRECTORY_PATH;
    this._loadFailed = false;
    this._loading = true;
    return this.$.announcement.get().then(
      (response) => {
        if (requestId !== this._requestId) {
          return;
        }
        const entry = findAnnouncementEntry(response);
        if (!entry) {
          // Confirmed absent, so the empty form is the create case.
          this._resetEntry();
          this._loading = false;
          return;
        }
        const properties = entry.properties || {};
        this._exists = true;
        this._entry = {
          enabled: !!properties.enabled,
          message: properties.message || '',
          linkUrl: properties.linkUrl || '',
          linkLabel: properties.linkLabel || '',
        };
        this._clearMessageError();
        this._loading = false;
      },
      (err) => {
        if (requestId !== this._requestId) {
          return;
        }
        this._loading = false;
        if (this._isAbortError(err)) {
          return;
        }
        if (this._isNotFound(err)) {
          // Confirmed absent, so the empty form is the create case.
          this._resetEntry();
          return;
        }
        // Anything else leaves existence unknown. Keep the form disabled rather than offering a
        // save that would POST the reserved id over an entry that may already exist.
        this._loadFailed = true;
        this._notifyError('announcementManagement.errorLoading', err);
      },
    );
  }

  _save() {
    if (this._busy || !this._validate()) {
      return Promise.resolve();
    }
    const properties = {
      id: ANNOUNCEMENT_ENTRY_ID,
      enabled: !!this._entry.enabled,
      message: (this._entry.message || '').trim(),
      linkUrl: (this._entry.linkUrl || '').trim(),
      linkLabel: (this._entry.linkLabel || '').trim(),
    };
    this.$.announcement.data = {
      'entity-type': 'directoryEntry',
      directoryName: ANNOUNCEMENT_DIRECTORY,
      id: ANNOUNCEMENT_ENTRY_ID,
      properties,
    };
    this._saving = true;
    if (this._exists) {
      this.$.announcement.path = ANNOUNCEMENT_ENTRY_PATH;
      return this._persist(this.$.announcement.put());
    }
    this.$.announcement.path = ANNOUNCEMENT_DIRECTORY_PATH;
    return this._persist(this.$.announcement.post());
  }

  _persist(request) {
    return request.then(
      () => {
        this._saving = false;
        this._exists = true;
        this.notify({ message: this.i18n('announcementManagement.saved') });
        // Let the banner of the current session pick the new value up without a reload.
        document.dispatchEvent(new CustomEvent(ANNOUNCEMENT_UPDATED_EVENT));
      },
      (err) => {
        this._saving = false;
        if (!this._isAbortError(err)) {
          this._notifyError('announcementManagement.errorSaving', err);
        }
      },
    );
  }

  _resetEntry() {
    this._exists = false;
    this._entry = { enabled: false, message: '', linkUrl: '', linkLabel: '' };
    this._clearMessageError();
  }

  _isNotFound(err) {
    return (
      (err != null ? err.status : undefined) === 404 ||
      (err != null ? err.statusCode : undefined) === 404 ||
      (err != null && err.response != null ? err.response.status : undefined) === 404
    );
  }

  _isAbortError(err) {
    return (err != null ? err.name : undefined) === 'AbortError';
  }

  _notifyError(messageKey, err) {
    console.warn(`nuxeo-announcement-management: ${messageKey}`, err);
    this.notify({
      message: `${this.i18n('label.error').toUpperCase()}: ${this.i18n(messageKey)}`,
    });
  }

  _validate() {
    const message = (this._entry.message || '').trim();
    if (this._entry.enabled && !message) {
      return this._failMessageValidation(this.i18n('announcementManagement.message.required'));
    }
    if (message.length > ANNOUNCEMENT_MAX_LENGTH) {
      return this._failMessageValidation(this.i18n('announcementManagement.message.tooLong', ANNOUNCEMENT_MAX_LENGTH));
    }
    this._clearMessageError();
    if (!this._entry.enabled) {
      // A disabled announcement is never rendered, and the banner already tolerates an unsafe link
      // by dropping it. Validating the link here would block the very action that makes it harmless.
      return true;
    }
    // The link fields are plain inputs, so let iron-form run their own validators.
    if (!this.$.form.validate()) {
      return false;
    }
    const linkUrl = (this._entry.linkUrl || '').trim();
    if (linkUrl && !sanitizeAnnouncementLink(linkUrl)) {
      this.notify({ message: this.i18n('announcementManagement.linkUrl.invalid') });
      return false;
    }
    return true;
  }

  _failMessageValidation(error) {
    this._messageError = error;
    this._messageInvalid = true;
    return false;
  }

  _clearMessageError() {
    this._messageInvalid = false;
    this._messageError = '';
  }
}

customElements.define(AnnouncementManagement.is, AnnouncementManagement);
