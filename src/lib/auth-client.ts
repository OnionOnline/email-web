import {createAuthClient} from 'better-auth/react';

export const authClient = createAuthClient({});

export type AuthUser = {
	name: string;
	email: string;
	image?: string | null;
};

export function getAuthUser(value: unknown): AuthUser | null {
	if (!value || typeof value !== 'object') return null;
	const session = value as Record<string, unknown>;
	const user = session.user;
	if (!user || typeof user !== 'object') return null;
	const fields = user as Record<string, unknown>;
	if (typeof fields.name !== 'string' || typeof fields.email !== 'string') return null;
	return {
		name: fields.name,
		email: fields.email,
		image: typeof fields.image === 'string' || fields.image === null ? fields.image : undefined,
	};
}
