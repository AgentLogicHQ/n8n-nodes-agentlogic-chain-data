import {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

// AgentLogic API key credentials. The key is issued per buyer (see the
// Chain Data API's API-key path) and sent as the X-API-Key header. The
// base URL is configurable so the same credential works against a
// local or self-hosted deployment of the API.
export class AgentLogicApi implements ICredentialType {
	name = 'agentLogicApi';

	displayName = 'AgentLogic API';

	documentationUrl = 'https://chain-data-api.agentlogic.workers.dev/openapi.json';

	properties: INodeProperties[] = [
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://chain-data-api.agentlogic.workers.dev',
			placeholder: 'https://chain-data-api.agentlogic.workers.dev',
			description: 'Base URL of the AgentLogic Chain Data API',
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description: 'Your AgentLogic API key (starts with al1_)',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-Key': '={{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/health',
		},
	};
}
