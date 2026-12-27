import {createAuthClient} from 'better-auth/react';
import {anonymousClient} from 'better-auth/client/plugins';
import {passkeyFetchOptions} from './passkey-flow';
import {passkeyClient} from '@better-auth/passkey/client';

export const authClient = createAuthClient({fetchOptions: passkeyFetchOptions, plugins: [anonymousClient(), passkeyClient()]});

export type AuthUser = {
	id: string;
	name: string;
	email: string;
	image?: string | null;
	isAnonymous: boolean;
	coreId?: string;
};

export function getAuthUser(value: unknown): AuthUser | null {
	if (!value || typeof value !== 'object') return null;
	const session = value as Record<string, unknown>;
	const user = session.user;
	if (!user || typeof user !== 'object') return null;
	const fields = user as Record<string, unknown>;
	if (typeof fields.id !== 'string' || typeof fields.name !== 'string' || typeof fields.email !== 'string') return null;
	return {
		id: fields.id,
		name: fields.name,
		email: fields.email,
		image: typeof fields.image === 'string' || fields.image === null ? fields.image : undefined,
		isAnonymous: fields.isAnonymous === true,
		coreId: typeof (fields.profile as {coreId?: unknown} | undefined)?.coreId === 'string' ? (fields.profile as {coreId: string}).coreId : undefined,
	};
}
