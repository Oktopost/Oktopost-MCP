export interface Connection {
	url: string;
	headers: Record<string, string>;
	/** What is missing or wrong in the configuration, for the user to fix. */
	problem?: string;
}

/** A personal access token or a service user token, with its region if known. */
const TOKEN = /^okt_(?:pat|svc)_(eu_)?/;

const MCP_URLS = {
	us: 'https://mcp.oktopost.com',
	eu: 'https://mcp.eu.oktopost.com',
};

/**
 * A pasted value without the whitespace, zero-width characters and quotes that
 * came along with it. Some clients pass "${NAME}" as is when NAME is not set.
 */
function clean(value = ''): string {
	const cleaned = value
		.replace(/[\s\u200B-\u200D\u2060\uFEFF]/g, '')
		.replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '');

	return /^\$\{.*\}$/.test(cleaned) ? '' : cleaned;
}

function problemWith(
	apiKey: string,
	accountId: string,
	region: string
): string | undefined {
	if (!apiKey) {
		return 'OKTOPOST_API_KEY is not set. Set it to a personal access token, or to an API key together with OKTOPOST_ACCOUNT_ID, then restart the MCP server.';
	}

	if (!accountId) {
		return 'OKTOPOST_ACCOUNT_ID is not set. An API key also needs its account ID: set it, then restart the MCP server.';
	}

	if (region !== 'us' && region !== 'eu') {
		return 'OKTOPOST_ACCOUNT_REGION is not a known region. Set it to us or eu, then restart the MCP server.';
	}
}

/**
 * Where to connect and which credentials to send. A personal access token
 * (okt_pat_<us|eu>_...) or a service user token (okt_svc_<us|eu>_...) is enough
 * on its own: it names its owner and region, so an account ID or region set next
 * to it is not used. A legacy API key needs both.
 */
export function connectionFrom(
	env: Record<string, string | undefined>
): Connection {
	const credential = clean(env.OKTOPOST_API_KEY);

	const token = TOKEN.exec(credential);

	if (token) {
		const isEu = token[1] !== undefined;

		return {
			url: env.MCP_HOST || (isEu ? MCP_URLS.eu : MCP_URLS.us),
			headers: { Authorization: `Bearer ${credential}` },
		};
	}

	const accountId = clean(env.OKTOPOST_ACCOUNT_ID);
	const region = clean(env.OKTOPOST_ACCOUNT_REGION).toLowerCase() || 'us';

	return {
		url: env.MCP_HOST || MCP_URLS.us,
		headers: {
			'X-Oktopost-Account-ID': accountId || '-',
			'X-Oktopost-API-Key': credential || '-',
			'X-Oktopost-Region': region,
		},
		problem: problemWith(credential, accountId, region),
	};
}
