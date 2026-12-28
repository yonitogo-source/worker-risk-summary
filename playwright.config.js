const { devices } = require('@playwright/test');
module.exports = { testDir: 'tests', timeout: 40000, workers: 2, use: { baseURL: 'http://localhost:4180/', locale: 'he-IL', timezoneId: 'Asia/Jerusalem' }, webServer: { command: 'python3 -m http.server 4180', port: 4180, stderr: 'ignore', reuseExistingServer: true },
  projects: [{ name: 'phone', use: { ...devices['Pixel 7'], locale: 'he-IL' } }, { name: 'ipad', use: { viewport: { width: 820, height: 1180 }, hasTouch: true } }, { name: 'desktop', use: { viewport: { width: 1280, height: 900 } } }] };
