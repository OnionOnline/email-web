import {RE2JS} from 're2js';

export const MAX_WHITELIST_REGEX_PROGRAM_SIZE = 128;

export function validateWhitelistRegex(input: string): {value: string; error?: string} {
	let value = input.trim();
	if (!value || value.length > 512) return {value, error: 'Regex patterns must be between 1 and 512 characters.'};
	if (value.startsWith('/')) {
		const match = value.match(/^\/(.*)\/i?$/);
		if (!match) return {value, error: 'Use a regex pattern without flags, or /pattern/i.'};
		value = match[1];
	}
	if (!value.includes('@')) return {value, error: 'Regex must contain @.'};
	if (/[\x00-\x1f\x7f]/.test(value)) return {value, error: 'Regex cannot contain control characters.'};
	try {
		const regex = RE2JS.compile(value, RE2JS.CASE_INSENSITIVE);
		if (regex.programSize() > MAX_WHITELIST_REGEX_PROGRAM_SIZE) return {value, error: 'Regex is too complex. Use a simpler pattern.'};
	} catch {
		return {value, error: 'Invalid or unsupported regex. Use RE2 syntax; backreferences and lookaround are not supported.'};
	}
	return {value};
}
