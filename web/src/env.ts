import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	PUBLIC_API_URL: {
		public: true,
		// Inlined at build time: the API origin is fixed per deployment.
		static: true,
		description:
			'Base URL of the Safety Stop API. Defaults to the docker compose API in dev and api.safetystop.phiko.dev in production.',
		schema: (value) => value || undefined
	}
});
