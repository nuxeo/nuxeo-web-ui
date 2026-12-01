import * as fs from 'fs';
import * as path from 'path';
import { After, Status } from '@cucumber/cucumber';

After(async function (scenario) {
  const { status } = scenario.result;
  if (process.env.SCREENSHOTS_PATH && status === Status.FAILED) {
    // Not mkdirp: under ESM, `import * as mkdirp` does not expose mkdirp 0.5's `sync`, so this hook threw
    // "mkdirp.sync is not a function" on every failed scenario and no screenshot was ever saved.
    fs.mkdirSync(process.env.SCREENSHOTS_PATH, { recursive: true });
    const filename = path.join(process.env.SCREENSHOTS_PATH, `${scenario.pickle.name} (${status}).png`);
    const screenshot = await browser.saveScreenshot(filename);
    this.attach(screenshot, 'image/png');
  }
});
