import { describe, it, expect } from '@jest/globals';
import { connectionFrom } from '../src/connection';

const US_PAT = 'okt_pat_us_001_002_tok1_secret';
const EU_PAT = 'okt_pat_eu_001_002_tok1_secret';

describe('connectionFrom', () => {
	it.each([
		[US_PAT, 'https://mcp.oktopost.com'],
		[EU_PAT, 'https://mcp.eu.oktopost.com'],
	])('connects with only a token, in its own region', (token, url) => {
		expect(connectionFrom({ OKTOPOST_API_KEY: token })).toEqual({
			url,
			headers: { Authorization: `Bearer ${token}` },
		});
	});

	it('ignores an account ID and region left over from an API key', () => {
		const env = {
			OKTOPOST_API_KEY: ` ${EU_PAT}\n`,
			OKTOPOST_ACCOUNT_ID: '001',
			OKTOPOST_ACCOUNT_REGION: 'us',
		};

		expect(connectionFrom(env)).toEqual({
			url: 'https://mcp.eu.oktopost.com',
			headers: { Authorization: `Bearer ${EU_PAT}` },
		});
	});

	it.each([US_PAT, EU_PAT, 'legacy-key'])('keeps MCP_HOST', credential => {
		const env = {
			OKTOPOST_API_KEY: credential,
			MCP_HOST: 'http://localhost:8100',
		};

		expect(connectionFrom(env).url).toBe('http://localhost:8100');
	});

	it('sends an API key as before, EU accounts included', () => {
		const env = {
			OKTOPOST_API_KEY: 'legacy-key',
			OKTOPOST_ACCOUNT_ID: '001',
			OKTOPOST_ACCOUNT_REGION: 'eu',
		};

		expect(connectionFrom(env)).toEqual({
			url: 'https://mcp.oktopost.com',
			headers: {
				'X-Oktopost-Account-ID': '001',
				'X-Oktopost-API-Key': 'legacy-key',
				'X-Oktopost-Region': 'eu',
			},
		});
	});

	it('keeps the defaults when nothing is set', () => {
		expect(connectionFrom({}).headers).toEqual({
			'X-Oktopost-Account-ID': '-',
			'X-Oktopost-API-Key': '-',
			'X-Oktopost-Region': 'us',
		});
	});
});
