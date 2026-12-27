export async function retainCoreIdOnly(db: D1Database, userId: string, suggestedEmail?: string): Promise<void> {
	const now = Math.floor(Date.now() / 1000);
	const statements = [
		db.prepare(`UPDATE user SET email = ?, name = 'CorePass', image = NULL, emailVerified = 0, isAnonymous = 0, updatedAt = ? WHERE id = ?`).bind(`${userId}@corepass.onion.email`, now, userId),
		db.prepare(`UPDATE corepass_profile SET o18y = 0, o21y = 0, kyc = 0, kycDoc = NULL, backedUp = NULL, providedTill = NULL WHERE userId = ?`).bind(userId),
	];
	if (suggestedEmail) {
		// An open prompt (dismissed = 0) holds a draft. Never replace a previous choice.
		statements.unshift(db.prepare(`INSERT INTO account_notification (userId, email, dismissed, updatedAt)
			SELECT u.id, ?, 0, ?
			FROM user u JOIN corepass_profile p ON p.userId = u.id
			WHERE u.id = ? AND u.isAnonymous = 1 AND (p.providedTill IS NULL OR p.providedTill > ?)
			ON CONFLICT(userId) DO NOTHING`).bind(suggestedEmail, now, userId, now));
	}
	await db.batch(statements);
}
