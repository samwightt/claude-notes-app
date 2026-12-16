import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: 'e2e',
	webServer: { command: 'pnpm build && pnpm preview --port 4173', port: 4173 },
	use: { launchOptions: { executablePath: process.env.PW_CHROMIUM }, baseURL: 'http://localhost:4173' }
});
