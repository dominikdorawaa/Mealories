import { createServer } from 'node:http';

const PORT = Number(process.env.PORT || 8090);
const READ_DELAY_MS = Number(process.env.READ_DELAY_MS || 4000);
const MATCH_DELAY_MS = Number(process.env.MATCH_DELAY_MS || 2000);

const RECIPE = {
  recipes: [
    {
      name: 'Naleśniki z twarogiem',
      portions: 4,
      prep_time: 30,
      ingredients: [
        { name: 'mleko', amount: 500, unit: 'ml' },
        { name: 'jajka', amount: 2, unit: 'piece' },
        { name: 'mąka pszenna', amount: 250, unit: 'g' },
        { name: 'masło', amount: 20, unit: 'g' },
        { name: 'twaróg', amount: 250, unit: 'g' },
        { name: 'cukier', amount: 2, unit: 'tbsp' },
      ],
      steps: ['Zmiksuj mleko, jajka i mąkę.', 'Smaż cienkie naleśniki na maśle.', 'Wymieszaj twaróg z cukrem i nadziewaj.'],
    },
  ],
};

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function completion(content) {
  return JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(content) } }] });
}

function choices(userContent) {
  const request = JSON.parse(userContent);
  return {
    ingredients: request.ingredients
      .filter(ingredient => ingredient.candidates.length > 0)
      .map(ingredient => ({ id: ingredient.id, product: ingredient.candidates[0].id })),
  };
}

async function answerChat(body) {
  const userContent = JSON.parse(body).messages.find(message => message.role === 'user').content;
  if (typeof userContent === 'string' && userContent.startsWith('{"ingredients"')) {
    await wait(MATCH_DELAY_MS);
    return completion(choices(userContent));
  }
  await wait(READ_DELAY_MS);
  return completion(RECIPE);
}

createServer((request, response) => {
  let body = '';
  request.on('data', chunk => (body += chunk));
  request.on('end', async () => {
    const json = request.method === 'POST' && request.url.endsWith('/chat/completions')
      ? await answerChat(body)
      : JSON.stringify({ products: [], count: 0, status: 0 });
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(json);
  });
}).listen(PORT, () => console.log(`Fake AI and Open Food Facts listening on ${PORT}`));
