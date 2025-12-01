import { config } from 'dotenv';
import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage } from '@langchain/core/messages';

config();

async function test() {
    console.log('Testing OpenAI API...');
    try {
        const model = new ChatOpenAI({
            modelName: 'gpt-4o-mini',
            temperature: 0,
            maxRetries: 1,
            timeout: 10000,
        });

        console.log('Sending text request...');
        const response = await model.invoke([new HumanMessage('Hello, are you working?')]);
        console.log('Response:', response.content);
    } catch (error) {
        console.error('API Test Failed:', error);
    }
}

test();
