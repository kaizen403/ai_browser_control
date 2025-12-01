import { config } from 'dotenv';
import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage } from '@langchain/core/messages';

config();

async function test() {
    console.log('Testing OpenAI Vision...');
    try {
        const model = new ChatOpenAI({
            modelName: 'gpt-4o-mini',
            temperature: 0,
            maxRetries: 1,
            timeout: 30000,
        });

        // A tiny 1x1 red pixel base64 image
        const base64Image = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

        console.log('Sending image request...');
        const response = await model.invoke([
            new HumanMessage({
                content: [
                    { type: 'text', text: 'What color is this image?' },
                    { type: 'image_url', image_url: { url: `data:image/png;base64,${base64Image}` } },
                ],
            }),
        ]);
        console.log('Response:', response.content);
    } catch (error) {
        console.error('Vision Test Failed:', error);
    }
}

test();
