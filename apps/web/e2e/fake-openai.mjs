// Stands in for OpenAI's API, so that no test sends code to it or costs money.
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

const reply = (model) => ({
  id: 'resp_test',
  object: 'response',
  created_at: 0,
  status: 'completed',
  model,
  output: [
    {
      id: 'msg_test',
      type: 'message',
      role: 'assistant',
      status: 'completed',
      content: [{ type: 'output_text', text: JSON.stringify(suggestions), annotations: [] }],
    },
  ],
});

createServer(async (request, response) => {
  if (request.method === 'GET') return response.end('ready');
  let body = '';
  for await (const chunk of request) body += chunk;
  const isOverloaded = body.includes('provider is down');
  response.writeHead(isOverloaded ? 503 : 200, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(isOverloaded ? {} : reply(JSON.parse(body).model)));
}).listen(Number(process.env.PORT), '127.0.0.1');
