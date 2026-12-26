// Stands in for Anthropic's API, so that no test sends code to it or costs money.
import { createServer } from 'node:http';

const suggestions = {
  functions: [
    {
      line: 1,
      docstring: 'Add up the prices.',
      renames: [{ old: 'x', new: 'amount' }],
    },
  ],
};

const message = (model) => ({
  id: 'msg_test',
  type: 'message',
  role: 'assistant',
  model,
  content: [{ type: 'text', text: JSON.stringify(suggestions) }],
  stop_reason: 'end_turn',
  stop_sequence: null,
  usage: { input_tokens: 1, output_tokens: 1 },
});

createServer(async (request, response) => {
  if (request.method === 'GET') return response.end('ready');
  let body = '';
  for await (const chunk of request) body += chunk;
  const isOverloaded = body.includes('provider is down');
  response.writeHead(isOverloaded ? 529 : 200, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(isOverloaded ? {} : message(JSON.parse(body).model)));
}).listen(Number(process.env.PORT), '127.0.0.1');
