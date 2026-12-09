/**
 * Test double for `@aws-sdk/client-s3`, which cannot be loaded by the Web Test Runner dev server.
 * `web-test-runner.config.mjs` maps the package to this module.
 */
export class S3Client {
  constructor(config) {
    this.config = config;
  }

  send() {
    return Promise.resolve({});
  }
}
