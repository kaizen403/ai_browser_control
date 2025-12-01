import fs from 'fs';
const logFile = 'agent.log';
function log(message) {
  console.log(message);
  fs.appendFileSync(logFile, message + '\n');
}
log('Starting main.js...');
import { config } from 'dotenv';
import { getNextAction } from './agent.js';
import { initializeBrowser, captureState, executeAction, closeBrowser } from './executor.js';

config();

async function main() {
  const goal = process.argv[2];

  if (!goal) {
    log('Please provide a goal as a command line argument.');
    log('Usage: pnpm start "Your goal here"');
    process.exit(1);
  }

  log(`Goal: ${goal}`);

  try {
    log('Initializing browser...');
    await initializeBrowser();

    let step = 0;
    const maxSteps = 15;
    const actionHistory = []; // Track last 3 actions to detect loops
    let previousError = null;

    while (step < maxSteps) {
      step++;
      log(`\n--- Step ${step} ---`);

      log('Capturing state...');
      const state = await captureState();

      log('Thinking...');
      const action = await getNextAction(goal, state.screenshot, state.url, state.title, state.interactiveElements, previousError);

      log(`Decided Action: ${action.description} (${action.type})`);

      // Check for loops (same selector 3 times in a row)
      actionHistory.push({ type: action.type, selector: action.selector });
      if (actionHistory.length > 3) actionHistory.shift();

      if (actionHistory.length === 3 &&
        actionHistory.every(a => a.selector === action.selector && a.type === action.type)) {
        log('LOOP DETECTED: Same action repeated 3 times. Forcing different strategy.');
        previousError = `You have tried the selector '${action.selector}' 3 times and it keeps failing. You MUST try a completely different selector or action type. Check the Interactive Elements list for alternatives.`;
        continue; // Skip execution, let agent think again
      }

      if (action.type === 'finish') {
        log('Agent indicates the goal is complete.');
        break;
      }

      const result = await executeAction(action);

      if (!result.success) {
        log(`Action failed: ${result.error}`);
        previousError = result.error; // Feed error back to agent
        // We continue to the next step to see if the agent can recover
      } else {
        previousError = null; // Clear error on success
      }
    }

    if (step >= maxSteps) {
      log('Maximum steps reached. Stopping.');
    }

  } catch (error) {
    log(`An error occurred: ${error}`);
  } finally {
    await closeBrowser();
  }
}

main();
