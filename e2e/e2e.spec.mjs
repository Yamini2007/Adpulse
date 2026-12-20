import { chromium } from 'playwright';

const BASE_URL = process.env.ADPULSE_URL || 'http://localhost:4200';
const EMAIL = `e2e_${Date.now()}@example.com`;
const PASSWORD = 'password123';

async function run() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  // 1. Register and log in
  await page.goto(`${BASE_URL}/login`);
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button:has-text("Register")');
  await page.waitForSelector('text=Registered. You can log in now.');

  await page.click('button:has-text("Log in")');
  await page.waitForURL(`${BASE_URL}/`);

  // 2. Create advertiser and campaign
  await page.click('a:has-text("Campaigns")');
  await page.waitForURL(`${BASE_URL}/manage`);
  await page.fill('input[placeholder="Advertiser name"]', 'E2E Brand');
  await page.click('button:has-text("Add")');
  await page.waitForSelector('text=E2E Brand');

  await page.fill('input[name="n"]', 'E2E Search');
  await page.fill('input[name="r"]', 'North');
  await page.fill('input[name="b"]', '1200');
  await page.selectOption('select[name="a"]', { label: 'E2E Brand' });
  await page.click('button:has-text("Create")');
  await page.waitForSelector('text=E2E Search');

  // 3. Load sample data and verify metrics, chart, and alerts
  await page.click('a:has-text("Dashboard")');
  await page.waitForURL(`${BASE_URL}/`);
  await page.click('button:has-text("Load sample data")');
  await page.waitForSelector('text=DEMO High CPC');
  await page.waitForSelector('canvas');

  // 4. Filter by region and date
  await page.fill('input[type="date"] >> nth=0', '2026-11-10');
  await page.fill('input[type="date"] >> nth=1', '2026-11-30');
  await page.selectOption('select', 'North');
  await page.click('button:has-text("Apply")');
  await page.waitForSelector('text=DEMO High CPC');

  // 5. Mark an alert read, then resolve it
  await page.click('a:has-text("Alerts")');
  await page.waitForURL(`${BASE_URL}/alerts`);
  await page.waitForSelector('button:has-text("Mark read")');
  await page.click('button:has-text("Mark read") >> nth=0');
  await page.waitForSelector('span.badge.READ');
  await page.click('button:has-text("Resolve") >> nth=0');
  await page.waitForSelector('span.badge.RESOLVED');

  // 6. Log out and log in again
  await page.click('button:has-text("Log out")');
  await page.waitForURL(`${BASE_URL}/login`);
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button:has-text("Log in")');
  await page.waitForURL(`${BASE_URL}/`);
  await page.waitForSelector('text=DEMO High CPC');

  await browser.close();
  console.log('E2E Playwright flow PASSED for', EMAIL);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
