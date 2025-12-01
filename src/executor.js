import { chromium } from 'playwright';

let browser;
let page;

export async function initializeBrowser() {
    console.log('Launching Chromium...');
    browser = await chromium.launch({
        headless: false,
        args: ['--disable-blink-features=AutomationControlled']
    });
    console.log('Chromium launched. Creating new page...');
    page = await browser.newPage({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
    });
    console.log('Page created. Setting viewport...');
    // Set a reasonable viewport for screenshots
    await page.setViewportSize({ width: 1280, height: 720 });
    return page;
}

export async function captureState() {
    if (!page) throw new Error('Browser not initialized');

    let retries = 3;
    while (retries > 0) {
        try {
            // Capture smaller screenshot to avoid API payload limits
            const screenshot = await page.screenshot({
                encoding: 'base64',
                type: 'jpeg',
                quality: 20,
            });

            const base64Screenshot = typeof screenshot === 'string'
                ? screenshot
                : Buffer.from(screenshot).toString('base64');

            return {
                screenshot: base64Screenshot,
                url: page.url(),
                title: await page.title(),
                interactiveElements: await getInteractiveElements(),
            };
        } catch (error) {
            if (error.message.includes('Execution context was destroyed')) {
                console.log('Execution context destroyed, retrying captureState...');
                retries--;
                await new Promise(resolve => setTimeout(resolve, 1000));
            } else {
                throw error;
            }
        }
    }
    throw new Error('Failed to capture state after retries');
}

async function getInteractiveElements() {
    return await page.evaluate(() => {
        const elements = document.querySelectorAll('button, a, input, textarea, select, [role="button"], [role="link"]');
        return Array.from(elements)
            .filter(el => {
                const rect = el.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0 && window.getComputedStyle(el).visibility !== 'hidden';
            })
            .map((el, index) => {
                let label = el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('name') || '';
                label = label.slice(0, 50); // Truncate long labels

                const attributes = [];
                if (el.id) attributes.push(`id="${el.id}"`);
                if (el.name) attributes.push(`name="${el.name}"`);
                if (el.getAttribute('placeholder')) attributes.push(`placeholder="${el.getAttribute('placeholder')}"`);
                if (el.getAttribute('aria-label')) attributes.push(`aria-label="${el.getAttribute('aria-label')}"`);
                if (el.tagName === 'A' && el.href) attributes.push(`href="${el.href}"`);

                return `[ID: ${index}] ${el.tagName} (${attributes.join(', ')})${label ? ` - "${label}"` : ''}`;
            })
            .slice(0, 50) // Limit to top 50 elements to avoid token overflow
            .join('\n');
    });
}

export async function executeAction(action) {
    if (!page) throw new Error('Browser not initialized');

    console.log(`Executing action: ${action.type} - ${action.description}`);

    // Anti-detection: Add random delay (1-3 seconds)
    const delay = Math.floor(Math.random() * 2000) + 1000;
    await new Promise(resolve => setTimeout(resolve, delay));

    try {
        switch (action.type) {
            case 'goto':
                if (action.url) await page.goto(action.url);
                break;
            case 'click':
                if (action.selector) await page.click(action.selector);
                break;
            case 'type':
                if (action.selector && action.text) await page.type(action.selector, action.text);
                break;
            case 'fill':
                if (action.selector && action.text) await page.fill(action.selector, action.text);
                break;
            case 'press':
                if (action.key) await page.keyboard.press(action.key);
                break;
            case 'wait':
                await page.waitForTimeout(2000); // Default wait
                break;
            case 'screenshot':
                // Screenshot is handled by captureState, but we can support explicit one too
                await page.screenshot({ path: `screenshot-${Date.now()}.png` });
                break;
            case 'finish':
                console.log('Goal reached!');
                break;
            default:
                console.warn(`Unknown action type: ${action.type}`);
        }
        return { success: true };
    } catch (error) {
        console.error(`Failed to execute action: ${action.description}`, error);
        return { success: false, error: error.message };
    }
}

export async function closeBrowser() {
    if (browser) {
        console.log('Press Enter to close the browser...');
        await new Promise(resolve => {
            process.stdin.once('data', () => resolve());
        });
        await browser.close();
    }
}
