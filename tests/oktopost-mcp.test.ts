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
  let stderr: string;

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
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', 'src/index.ts'],
      env: {
        PATH: process.env.PATH ?? '',
        MCP_HOST: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
        ...env,
      },
      stderr: 'pipe',
    });
    stderr = '';
    transport.stderr?.on('data', chunk => (stderr += chunk));
    await client.connect(transport);
  };

  it.each(['okt_pat_eu_x', 'okt_svc_eu_x'])('sends only %s', async token => {
    await connect({
      OKTOPOST_API_KEY: token,
      OKTOPOST_ACCOUNT_ID: '001',
    });
    await client.listTools();
    await client.callTool({ name: 'list_advocates', arguments: {} });

    expect(received.map(({ url }) => url)).toEqual([
      '/mcp/tools/list',
      '/mcp/tools/call',
    ]);
    for (const { headers } of received) {
      expect(headers.authorization).toBe(`Bearer ${token}`);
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

  it.each([
    [{}, 'OKTOPOST_API_KEY is not set'],
    [{ OKTOPOST_API_KEY: 'legacy-key' }, 'OKTOPOST_ACCOUNT_ID is not set'],
  ])(
    'names the missing variable but still lists tools',
    async (env, missing) => {
      await connect(env as Record<string, string>);

      await expect(client.listTools()).resolves.toMatchObject({ tools: [] });
      await expect(
        client.callTool({ name: 'x', arguments: {} })
      ).rejects.toThrow(missing);
      expect(received.map(({ url }) => url)).toEqual(['/mcp/tools/list']);
      expect(stderr).toContain(missing);
      expect(stderr).not.toContain('is ready');
      expect(stderr).not.toContain('legacy-key');
    }
  );

  it('shows why the server refused the credentials', async () => {
    answer = { error: { code: -32000, message: REFUSAL } };
    await connect({ OKTOPOST_API_KEY: 'okt_pat_us_x' });

    await expect(client.listTools()).rejects.toThrow(REFUSAL);
    await expect(client.callTool({ name: 'x', arguments: {} })).rejects.toThrow(
      REFUSAL
    );
  });
});
