import { chromium } from 'playwright';

(async () => {
  const requiredEnvVars = [
    'TEST_USER1_EMAIL',
    'TEST_USER1_PASSWORD',
    'TEST_USER2_EMAIL',
    'TEST_USER2_PASSWORD',
  ];
  const missingEnvVars = requiredEnvVars.filter((key) => !process.env[key]);
  if (missingEnvVars.length > 0) {
    throw new Error(`Missing required environment variables: ${missingEnvVars.join(', ')}`);
  }

  const browser = await chromium.launch({ headless: true });
  
  const ctx1 = await browser.newContext();
  const ctx2 = await browser.newContext();
  
  const p1 = await ctx1.newPage();
  const p2 = await ctx2.newPage();
  
  [p1, p2].forEach(p => {
    p.on('dialog', async dialog => {
      console.log(`[Dialog on page] ${dialog.type()}: ${dialog.message()}`);
      await dialog.accept();
    });
    p.on('console', msg => {
      if (msg.type() === 'error') console.log(`[Page Console Error] ${msg.text()}`);
    });
  });
  
  const baseUrl = 'http://localhost:3000';
  
  const login = async (page, email, password) => {
    await page.goto(`${baseUrl}/login`);
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForURL(baseUrl + '/', { timeout: 15000 });
  };
  
  const sendMessage = async (page, userNum, role, message) => {
    console.log(`User ${userNum} (${role}) sending message...`);
    // wait until textarea is enabled
    await page.waitForFunction(() => {
      const ta = document.querySelector('textarea');
      return ta && !ta.disabled;
    }, { timeout: 15000 });
    
    await page.fill('textarea', message);
    
    // click send button
    await page.click('button.bg-blue-600.w-12.h-12', { force: true });
    
    // wait a bit for message to appear
    await page.waitForTimeout(1000);
    
    // end turn
    console.log(`User ${userNum} ending turn...`);
    await page.click('button:has-text("結束回合")');
    
    // wait for it to be disabled (meaning turn ended)
    await page.waitForFunction(() => {
      const ta = document.querySelector('textarea');
      return ta && ta.disabled;
    }, { timeout: 15000 });
    console.log(`User ${userNum} turn ended.`);
  };

  try {
    console.log("Logging in user 1...");
    await login(p1, process.env.TEST_USER1_EMAIL, process.env.TEST_USER1_PASSWORD);
    console.log("User 1 logged in.");
    
    console.log("Logging in user 2...");
    await login(p2, process.env.TEST_USER2_EMAIL, process.env.TEST_USER2_PASSWORD);
    console.log("User 2 logged in.");
    
    // User 1 creates debate
    const topicTitle = "E2E Test Debate " + Date.now();
    console.log("User 1 creating debate: " + topicTitle);
    await p1.goto(`${baseUrl}/debate`);
    await p1.fill('input[placeholder="請輸入辯論主題..."]', topicTitle);
    await p1.click('button:has-text("建立辯論房間")');
    
    await p1.waitForURL(/\/debate\/.+/, { timeout: 15000 });
    const roomId = p1.url().split('/').pop();
    console.log("Debate created, Room ID:", roomId);
    
    // User 2 goes to lobby and joins
    console.log("User 2 finding and joining debate...");
    await p2.goto(`${baseUrl}/debate`);
    
    // wait for the room to appear
    await p2.waitForSelector(`text=${topicTitle}`);
    const roomElement = await p2.locator('.bg-white', { hasText: topicTitle }).first();
    await roomElement.locator('button:has-text("加入")').click();
    
    await p2.waitForURL(/\/debate\/.+/, { timeout: 15000 });
    console.log("User 2 joined the debate.");
    
    // Phase 1: opening
    console.log("=== Phase: Opening ===");
    await sendMessage(p1, 1, 'pro', '這是正方的申論，長度必須超過十個字才能送出喔。');
    await sendMessage(p2, 2, 'con', '這是反方的申論，長度也必須超過十個字才能送出喔。');
    
    // Phase 2: cross_exam
    console.log("=== Phase: Cross Exam ===");
    await sendMessage(p1, 1, 'pro', '這是正方的質詢，請問反方對於剛才的論點有什麼看法？');
    await sendMessage(p2, 2, 'con', '這是反方的回答，我認為你的論點有很大的漏洞。');
    
    // Phase 3: closing
    console.log("=== Phase: Closing ===");
    await sendMessage(p1, 1, 'pro', '這是正方的結論，總結以上我們的觀點是正確的。');
    await sendMessage(p2, 2, 'con', '這是反方的結論，總結以上你們的觀點是錯誤的。');
    
    console.log("=== Debate Completed ===");
    
    // Check if AI Judge button is available
    await p1.waitForSelector('button:has-text("呼叫 AI 裁判結算")', { timeout: 30000 });
    console.log("AI Judge button appeared for User 1.");
    
    console.log("Triggering AI Judge...");
    await p1.click('button:has-text("呼叫 AI 裁判結算")');
    
    // wait for modal
    await p1.waitForSelector('text=裁判結果', { timeout: 90000 });
    console.log("AI Judge modal appeared successfully.");
    
    console.log("TEST PASSED SUCCESSFULLY!");
    
  } catch(e) {
    console.error("TEST FAILED!");
    console.error(e);
  } finally {
    await browser.close();
  }
})();
