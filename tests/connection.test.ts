import { describe, it, expect } from '@jest/globals';
import { connectionFrom } from '../src/connection';

const US_PAT = 'okt_pat_us_001_002_tok1_secret';
const EU_PAT = 'okt_pat_eu_001_002_tok1_secret';
const US_SVC = 'okt_svc_us_001_002_tok1_secret';
const EU_SVC = 'okt_svc_eu_001_002_tok1_secret';

describe('connectionFrom', () => {
	it.each([
		[US_PAT, 'https://mcp.oktopost.com'],
		[EU_PAT, 'https://mcp.eu.oktopost.com'],
		[US_SVC, 'https://mcp.oktopost.com'],
		[EU_SVC, 'https://mcp.eu.oktopost.com'],
	])('connects with only a token, in its own region', (token, url) => {
		expect(connectionFrom({ OKTOPOST_API_KEY: token })).toEqual({
			url,
			headers: { Authorization: `Bearer ${token}` },
		});
	});

	it.each([EU_PAT, EU_SVC])('ignores a leftover account ID and region', token => {
		const env = {
			OKTOPOST_API_KEY: ` ${token}\n`,
			OKTOPOST_ACCOUNT_ID: '001',
			OKTOPOST_ACCOUNT_REGION: 'us',
		};

		expect(connectionFrom(env)).toEqual({
			url: 'https://mcp.eu.oktopost.com',
			headers: { Authorization: `Bearer ${token}` },
		});
	});

	it.each([US_PAT, EU_PAT, EU_SVC, 'legacy-key'])('keeps MCP_HOST', credential => {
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

	it.each([
		`"${EU_PAT}"`,
		`“${EU_PAT}”`,
		`\u200B${EU_PAT}\uFEFF`,
		EU_PAT.replace('_tok1', '\n  _tok1'),
	])('cleans a pasted token', pasted => {
		expect(connectionFrom({ OKTOPOST_API_KEY: pasted })).toEqual({
			url: 'https://mcp.eu.oktopost.com',
			headers: { Authorization: `Bearer ${EU_PAT}` },
		});
	});

	it('cleans a pasted service user token', () => {
		expect(connectionFrom({ OKTOPOST_API_KEY: ` "${EU_SVC}"\n` })).toEqual({
			url: 'https://mcp.eu.oktopost.com',
			headers: { Authorization: `Bearer ${EU_SVC}` },
		});
	});

	it('cleans an API key, its account ID and its region', () => {
		const connection = connectionFrom({
			OKTOPOST_API_KEY: "'legacy-key' ",
			OKTOPOST_ACCOUNT_ID: ' 001 ',
			OKTOPOST_ACCOUNT_REGION: ' EU ',
		});

		expect(connection.problem).toBeUndefined();
		expect(connection.headers).toEqual({
			'X-Oktopost-Account-ID': '001',
			'X-Oktopost-API-Key': 'legacy-key',
			'X-Oktopost-Region': 'eu',
		});
	});

	it.each([
		[{}, 'OKTOPOST_API_KEY is not set'],
		[
			{ OKTOPOST_API_KEY: '${OKTOPOST_API_KEY}', OKTOPOST_ACCOUNT_ID: '001' },
			'OKTOPOST_API_KEY is not set',
		],
		[{ OKTOPOST_API_KEY: 'legacy-key' }, 'OKTOPOST_ACCOUNT_ID is not set'],
		[
			{
				OKTOPOST_API_KEY: 'legacy-key',
				OKTOPOST_ACCOUNT_ID: '001',
				OKTOPOST_ACCOUNT_REGION: 'asia',
			},
			'OKTOPOST_ACCOUNT_REGION is not a known region',
		],
	])('names what is missing or wrong', (env, problem) => {
		expect(connectionFrom(env).problem).toContain(problem);
		expect(connectionFrom(env).problem).not.toContain('legacy-key');
	});
});
