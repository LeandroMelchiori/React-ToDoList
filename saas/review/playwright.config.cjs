const {defineConfig} = require('@playwright/test');
module.exports = defineConfig({
  testDir: __dirname,
  testMatch: 'review.e2e.cjs',
  outputDir: require('node:path').join(require('node:os').tmpdir(),'taskflow-saas08-results'),
  use: { baseURL:'http://127.0.0.1:4188', launchOptions:{executablePath:process.env.CHROMIUM || undefined} },
  webServer: {
    command:'node node_modules/vite/bin/vite.js --config saas/review/vite.config.mjs',
    cwd:require('node:path').resolve(__dirname,'../..'),
    url:'http://127.0.0.1:4188'
  }
});
