/**
 * Test double for `@aws-sdk/lib-storage`, which imports Node's `stream` and cannot be loaded by the
 * Web Test Runner dev server. `web-test-runner.config.mjs` maps the package to this module.
 * It records the parameters given to `Upload` instead of talking to S3.
 */
export class Upload {
  constructor(options) {
    this.options = options;
    Upload.instances.push(this);
  }

  on() {
    return this;
  }

  abort() {}

  done() {
    return Promise.resolve({ Key: this.options.params.Key, Bucket: this.options.params.Bucket, ETag: '"etag"' });
  }
}

Upload.instances = [];
