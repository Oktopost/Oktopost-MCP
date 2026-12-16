import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { createServer, IncomingHttpHeaders, Server } from 'http';
import { AddressInfo } from 'net';

const REFUSAL = 'These credentials aren’t valid.';

/** Runs the real package against a local stand-in for the hosted server. */
describe('the running package', () => {
  let server: Server;
  let received: { url?: string; headers: IncomingHttpHeaders }[];
  let answer: object;
  let client: Client;

  beforeEach(async () => {
    received = [];
    answer = { result: { tools: [], content: [{ type: 'text', text: 'ok' }] } };
    server = createServer((request, response) => {
      received.push({ url: request.url, headers: request.headers });
      request.resume();
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify(answer));
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  });

  afterEach(async () => {
    await client.close();
    await new Promise(resolve => server.close(resolve));
  });

  const connect = async (env: Record<string, string>) => {
    client = new Client({ name: 'test', version: '1' });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ['--import', 'tsx', 'src/index.ts'],
        env: {
          PATH: process.env.PATH ?? '',
          MCP_HOST: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
          ...env,
        },
      })
    );
  };

  it('sends only the token', async () => {
    await connect({
      OKTOPOST_API_KEY: 'okt_pat_eu_x',
      OKTOPOST_ACCOUNT_ID: '001',
    });
    await client.listTools();
    await client.callTool({ name: 'list_advocates', arguments: {} });

    expect(received.map(({ url }) => url)).toEqual([
      '/mcp/tools/list',
      '/mcp/tools/call',
    ]);
    for (const { headers } of received) {
      expect(headers.authorization).toBe('Bearer okt_pat_eu_x');
      expect(headers).not.toHaveProperty('x-oktopost-api-key');
    }
  });

  it('sends an API key with its account ID and region', async () => {
    await connect({
      OKTOPOST_API_KEY: 'legacy-key',
      OKTOPOST_ACCOUNT_ID: '001',
      OKTOPOST_ACCOUNT_REGION: 'eu',
    });
    await client.listTools();

    expect(received[0].headers).toMatchObject({
      'x-oktopost-account-id': '001',
      'x-oktopost-api-key': 'legacy-key',
      'x-oktopost-region': 'eu',
    });
    expect(received[0].headers).not.toHaveProperty('authorization');
  });

  it('shows why the server refused the credentials', async () => {
    answer = { error: { code: -32000, message: REFUSAL } };
    await connect({ OKTOPOST_API_KEY: 'okt_pat_us_x' });

    await expect(client.listTools()).rejects.toThrow(REFUSAL);
    await expect(client.callTool({ name: 'x', arguments: {} })).rejects.toThrow(
      REFUSAL
    );
  });
});
