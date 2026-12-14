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
import { UploaderBehavior } from '@nuxeo/nuxeo-ui-elements/widgets/nuxeo-uploader-behavior.js';
import { Upload } from '@aws-sdk/lib-storage';
import '../../../test/ensure-nuxeo-global.js';
import '../index.js';

suite('S3 direct upload provider', () => {
  let provider;

  // Runs the provider's upload of a file and returns the parameters it handed to the AWS `Upload`.
  async function uploadParamsOf(file) {
    file.index = 0;
    await provider._upload(file, () => {});
    expect(Upload.instances).to.have.lengthOf(1);
    return Upload.instances[0].options.params;
  }

  setup(() => {
    Upload.instances.length = 0;
    const S3Provider = UploaderBehavior.getProviders().s3;
    provider = new S3Provider({}, '', false);
    provider.uploader = {};
    provider.batchId = 'batch-1';
    provider.extraInfo = { bucket: 'test-bucket', baseKey: '/some/base/key/' };
    provider.files = [];
    sinon.stub(provider, '_resource').returns({ post: sinon.stub().resolves({}), get: sinon.stub().resolves({}) });
  });

  teardown(() => {
    provider._stopKeepAlive();
    sinon.restore();
  });

  test('should register itself as the "s3" upload provider', () => {
    expect(UploaderBehavior.getProviders().s3).to.be.a('function');
  });

  suite('Content-Type of the uploaded object', () => {
    test('should fall back to application/octet-stream when the browser does not know the file type', async () => {
      const params = await uploadParamsOf(new File(['content'], 'test.eip', { type: '' }));
      expect(params.ContentType).to.equal('application/octet-stream');
    });

    test('should keep the file type provided by the browser', async () => {
      const params = await uploadParamsOf(new File(['content'], 'test.txt', { type: 'text/plain' }));
      expect(params.ContentType).to.equal('text/plain');
    });

    test('should send the bucket and a key built from the base key', async () => {
      const params = await uploadParamsOf(new File(['content'], 'test.eip', { type: '' }));
      expect(params.Bucket).to.equal('test-bucket');
      expect(params.Key).to.match(/^some\/base\/key\/.+/);
    });
  });
});
