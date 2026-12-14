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
import { isInstallDialogEnabled, navigateAndShowFallback } from '../elements/nuxeo-drive-utils.js';
import { useInstallDialogFlag, recordDriveLaunches } from './nuxeo-drive-test-helpers.test.js';

suite('nuxeo-drive-utils', () => {
  const setInstallDialogFlag = useInstallDialogFlag();

  suite('isInstallDialogEnabled', () => {
    test('is enabled when the property is not set', () => {
      expect(isInstallDialogEnabled()).to.be.true;
    });

    [false, 'false', 'FALSE', 'False', ' false '].forEach((value) => {
      test(`is disabled for ${JSON.stringify(value)}`, () => {
        setInstallDialogFlag(value);
        expect(isInstallDialogEnabled()).to.be.false;
      });
    });

    [true, 'true', 'TRUE', 'True'].forEach((value) => {
      test(`is enabled for ${JSON.stringify(value)}`, () => {
        setInstallDialogFlag(value);
        expect(isInstallDialogEnabled()).to.be.true;
      });
    });

    // An invalid or empty value falls back to the default rather than hiding the install guidance.
    ['', '   ', 'no', '0', 'off', 'disabled', null].forEach((value) => {
      test(`falls back to enabled for ${JSON.stringify(value)}`, () => {
        setInstallDialogFlag(value);
        expect(isInstallDialogEnabled()).to.be.true;
      });
    });
  });

  suite('navigateAndShowFallback', () => {
    const driveUrl = 'nxdrive://edit/http/localhost/nuxeo/user/Administrator';
    let element;
    let launched;

    setup(() => {
      element = { $: { dialog: { opened: false, toggle: sinon.spy() } } };
      launched = recordDriveLaunches();
    });

    teardown(() => {
      delete HTMLAnchorElement.prototype.click;
    });

    test('launches the Drive URL and opens the install dialog by default', () => {
      navigateAndShowFallback(element, driveUrl);
      expect(launched).to.deep.equal([driveUrl]);
      expect(element.$.dialog.toggle).to.have.been.calledOnce;
    });

    test('launches the Drive URL without opening the install dialog when the flag is false', () => {
      setInstallDialogFlag('FALSE');
      navigateAndShowFallback(element, driveUrl);
      expect(launched).to.deep.equal([driveUrl]);
      expect(element.$.dialog.toggle).to.not.have.been.called;
    });

    test('opens the install dialog when the flag has an invalid value', () => {
      setInstallDialogFlag('maybe');
      navigateAndShowFallback(element, driveUrl);
      expect(launched).to.deep.equal([driveUrl]);
      expect(element.$.dialog.toggle).to.have.been.calledOnce;
    });

    test('does not toggle a dialog that is already open', () => {
      element.$.dialog.opened = true;
      navigateAndShowFallback(element, driveUrl);
      expect(launched).to.deep.equal([driveUrl]);
      expect(element.$.dialog.toggle).to.not.have.been.called;
    });
  });
});
