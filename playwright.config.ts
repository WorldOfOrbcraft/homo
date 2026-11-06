import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir:'./tests/e2e',fullyParallel:true,workers:2,timeout:60000,expect:{timeout:30000},
  use:{baseURL:'http://127.0.0.1:5173',trace:'retain-on-failure'},
  webServer:{command:'npm run dev -- --strictPort',url:'http://127.0.0.1:5173',reuseExistingServer:!process.env.CI,timeout:30000},
  projects:[{name:'desktop',use:{...devices['Desktop Chrome']}},{name:'mobile',use:{...devices['iPhone 13'],defaultBrowserType:'chromium'}}],
})
