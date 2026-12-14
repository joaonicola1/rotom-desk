'use strict';

// Use the same MCP protocol and validation for terminal clients.
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');

async function query(name, args) {
  const client = new Client({ name: 'rotom-query', version: '1.0.0' });
  const env = process.env.ROTOM_PARTITION ? { ROTOM_PARTITION: process.env.ROTOM_PARTITION } : {};
    if (process.env.ROTOM_TRAINER) env.ROTOM_TRAINER=process.env.ROTOM_TRAINER;
  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath, args: [require.resolve('./server.cjs')], env
    }));
    if (!name) return (await client.listTools()).tools.map(t => t.name);
    const result = await client.callTool({ name, arguments: args });
    if (result.isError) throw new Error(result.content[0].text);
    return result.structuredContent;
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  (async () => console.log(JSON.stringify(await query(process.argv[2], JSON.parse(process.argv[3] || '{}')), null, 2)))()
    .catch(e => { console.error(e.message); process.exitCode = 1; });
}

module.exports = query;
