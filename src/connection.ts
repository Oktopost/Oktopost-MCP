export interface Connection {
	url: string;
	headers: Record<string, string>;
}

const PAT_PREFIX = 'okt_pat_';

const MCP_URLS = {
	us: 'https://mcp.oktopost.com',
	eu: 'https://mcp.eu.oktopost.com',
};

/**
 * Where to connect and which credentials to send. A personal access token
 * (okt_pat_<us|eu>_...) is enough on its own: it names its owner and region, so
 * an account ID or region set next to it is not used. A legacy API key needs both.
 */
export function connectionFrom(
	env: Record<string, string | undefined>
): Connection {
	const credential = env.OKTOPOST_API_KEY?.trim() || '-';

	if (credential.startsWith(PAT_PREFIX)) {
		const isEu = credential.startsWith(`${PAT_PREFIX}eu_`);

		return {
			url: env.MCP_HOST || (isEu ? MCP_URLS.eu : MCP_URLS.us),
			headers: { Authorization: `Bearer ${credential}` },
		};
	}

	return {
		url: env.MCP_HOST || MCP_URLS.us,
		headers: {
			'X-Oktopost-Account-ID': env.OKTOPOST_ACCOUNT_ID || '-',
			'X-Oktopost-API-Key': credential,
			'X-Oktopost-Region': env.OKTOPOST_ACCOUNT_REGION || 'us',
		},
	};
}
