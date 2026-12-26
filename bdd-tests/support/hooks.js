const { Before, After, setDefaultTimeout, Status } = require("@cucumber/cucumber");

setDefaultTimeout(15_000);

Before(async function () {
  await this.init();
});

After(async function (scenario) {
  if (scenario.result?.status === Status.FAILED && this.page) {
    try {
      const screenshot = await this.page.screenshot({ fullPage: true });
      await this.attach(screenshot, "image/png");
    } catch (error) {
      // Ignore screenshot errors if the browser/page is already closed.
    }
  }
  await this.cleanup();
});
