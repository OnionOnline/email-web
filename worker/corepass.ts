export async function retainCoreIdOnly(db: D1Database, userId: string): Promise<void> {
	const now = Math.floor(Date.now() / 1000);
	await db.batch([
		db.prepare(`UPDATE user SET email = ?, name = 'CorePass', image = NULL, emailVerified = 0, isAnonymous = 0, updatedAt = ? WHERE id = ?`).bind(`${userId}@corepass.onion.email`, now, userId),
		db.prepare(`UPDATE corepass_profile SET o18y = 0, o21y = 0, kyc = 0, kycDoc = NULL, backedUp = NULL, providedTill = NULL WHERE userId = ?`).bind(userId),
	]);
}
