import { ChatOpenAI } from '@langchain/openai';
import { z } from 'zod';
import { StructuredOutputParser } from '@langchain/core/output_parsers';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';

const actionSchema = z.object({
    type: z.enum(['goto', 'click', 'type', 'fill', 'press', 'wait', 'screenshot', 'finish']),
    selector: z.string().optional().describe('CSS selector for the element to interact with. PREFER attributes like [name="..."], [aria-label="..."], or text content.'),
    url: z.string().optional().describe('URL to navigate to (for goto action)'),
    text: z.string().optional().describe('Text to type or fill'),
    key: z.string().optional().describe('Key to press (for press action)'),
    description: z.string().describe('Human readable description of the action'),
});

const parser = StructuredOutputParser.fromZodSchema(actionSchema);

import fs from 'fs';
const logFile = 'agent.log';
function log(message) {
    console.log(message);
    try { fs.appendFileSync(logFile, message + '\n'); } catch (e) { }
}

export async function getNextAction(goal, screenshot, url, title, interactiveElements, previousError = null) {
    log(`Entering getNextAction. Screenshot type: ${typeof screenshot}, Length: ${screenshot ? screenshot.length : 'null'}`);
    log(`Interactive Elements Length: ${interactiveElements ? interactiveElements.length : 0}`);
    if (previousError) log(`Previous Error: ${previousError}`);
    const model = new ChatOpenAI({
        modelName: 'gpt-4o-mini', // Switch to mini for better stability/speed
        temperature: 0,
        maxTokens: 1000,
        timeout: 30000,
    });

    const formatInstructions = parser.getFormatInstructions();

    const messages = [
        new SystemMessage({
            content: `You are a browser automation agent. Your goal is to achieve the user's request by interacting with the page.
      
      User Goal: ${goal}
      
      Current URL: ${url}
      Current Title: ${title}
      
      Current URL: ${url}
      Current Title: ${title}

      Interactive Elements (Simplified DOM):
      ${interactiveElements}
      
      ${previousError ? `PREVIOUS ACTION FAILED WITH ERROR:
      ${previousError}
      
      CRITICAL: Learn from this error. Do NOT repeat the same selector. Try a completely different approach.
      ` : ''}
      Analyze the provided screenshot to understand the current state of the page.
      Decide the SINGLE next best action to take to progress towards the goal.
      
      If the goal is achieved, return a 'finish' action.
      
      Supported actions:
      - goto: Navigate to a URL (requires 'url')
      - click: Click an element (requires 'selector')
      - type: Type text into an element (requires 'selector', 'text')
      - fill: Fill an input field (requires 'selector', 'text')
      - press: Press a specific key (requires 'key', optional 'selector')
      - wait: Wait for a duration or element (currently just generic wait)
      - finish: Indicate that the goal is complete
      
      ${formatInstructions}
      
      IMPORTANT SELECTOR SYNTAX (Playwright-only):
      - ALWAYS use the 'Interactive Elements' list to find selectors with exact attributes.
      - Valid selector examples:
        ✅ 'button[aria-label="Watch on YouTube"]' (attribute)
        ✅ 'a[href="https://youtube.com/..."]' (from DOM list)
        ✅ 'input[name="q"]' (from DOM list)
        ✅ 'text="Watch on YouTube"' (Playwright text selector)
        ❌ 'button:contains("text")' (INVALID - jQuery only, will crash)
        ❌ 'button >> text("text")' (INVALID - old syntax)
      - If an element has an ID or name in the DOM list, USE IT.
      - Google Search often uses 'textarea[name="q"]'.
      - If you need to search, first 'fill' the input, then 'press' Enter.
      - If you are on a search results page, click the most relevant result.
      - If the goal involves playing a video, ensure you click the video thumbnail to start playback.
      
      CRITICAL POPUP/MODAL HANDLING:
      - If you see a popup, modal, overlay, or dialog box (e.g., "Choose How You Watch", "Accept Cookies", "Sign In"), you MUST handle it IMMEDIATELY before doing anything else.
      - Look for buttons like "Watch Here", "Accept", "Reject", "Continue", "Close", "X" and click them to dismiss the modal.
      - Modals block access to the main page content, so clearing them is the top priority.
      
      GOAL PARSING:
      - If the goal says "open YouTube" or "go to YouTube", navigate directly to 'https://www.youtube.com' first.
      - If the goal says "open [SiteName]" or "go to [SiteName]", try to navigate to that site's URL directly (e.g., "open Twitter" → 'https://twitter.com').
      - Only use search engines if the goal explicitly asks to search or doesn't specify a clear site.
      - If you see a CAPTCHA or 'Unusual traffic' page, return a 'wait' action and describe the situation.
      - If the current URL is 'about:blank', you MUST navigate to 'https://duckduckgo.com' (Google blocks bots).
      - If you need to search, prefer DuckDuckGo over Google to avoid CAPTCHAs.
      - If a cookie consent or popup appears, handle it (e.g., click 'Reject all' or 'Accept').
      `
        }),
        new HumanMessage({
            content: [
                {
                    type: 'text',
                    text: 'Here is the screenshot of the current page state. What should I do next?',
                },
                {
                    type: 'image_url',
                    image_url: {
                        url: `data:image/png;base64,${screenshot}`,
                    },
                },
            ],
        }),
    ];

    let retries = 3;
    while (retries > 0) {
        try {
            log(`Payload size (screenshot length): ${screenshot.length}`);
            log('Invoking model...');
            const response = await model.invoke(messages);
            log('Model responded. Parsing...');
            const parsedAction = await parser.parse(response.content);
            return parsedAction;
        } catch (e) {
            log(`Model call failed. Retries left: ${retries - 1}. Error: ${e}`);
            retries--;
            if (retries === 0) throw e;
            await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2s before retry
        }
    }
}
