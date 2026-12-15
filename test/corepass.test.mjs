import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {retainCoreIdOnly} from '../worker/corepass.ts';

test('CorePass registration retains the verified Core ID without profile attributes', async () => {
	const db = new DatabaseSync(':memory:');
	try {
		db.exec(readFileSync(new URL('../migrations/0001_portal_initial.sql', import.meta.url), 'utf8'));
		db.prepare('INSERT INTO user (id, name, email, emailVerified, image, isAnonymous, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
			.run('corepass-user', 'Personal name', 'personal@example.com', 1, 'https://example.com/avatar', 1, 1, 1);
		db.prepare('INSERT INTO corepass_profile (id, userId, coreId, o18y, o21y, kyc, kycDoc, backedUp, providedTill) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
			.run('profile', 'corepass-user', 'CB01EXAMPLE', 1, 1, 1, 'document', 1, 2000000000);
		const d1 = {prepare(sql) {return {bind(...args) {return {run: async () => db.prepare(sql).run(...args)};}};}, async batch(statements) {return Promise.all(statements.map((statement) => statement.run()));}};
		await retainCoreIdOnly(d1, 'corepass-user');
		const user = db.prepare('SELECT name, email, emailVerified, image, isAnonymous FROM user WHERE id = ?').get('corepass-user');
		assert.equal(user.email, 'corepass-user@corepass.onion.email');
		assert.equal(user.name, 'CorePass');
		assert.equal(user.emailVerified, 0);
		assert.equal(user.image, null);
		assert.equal(user.isAnonymous, 0);
		const profile = db.prepare('SELECT coreId, o18y, o21y, kyc, kycDoc, backedUp, providedTill FROM corepass_profile WHERE userId = ?').get('corepass-user');
		assert.equal(profile.coreId, 'CB01EXAMPLE');
		assert.deepEqual([profile.o18y, profile.o21y, profile.kyc, profile.kycDoc, profile.backedUp, profile.providedTill], [0, 0, 0, null, null, null]);
	} finally {
		db.close();
	}
});
