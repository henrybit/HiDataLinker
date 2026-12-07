import { describe, expect, it } from 'vitest';
import { replicaStatusCommand, replicationStatusSql } from './mariadb-status';

describe('MariaDB replication status', () => {
	it('picks the replica command for the server release', () => {
		expect(replicaStatusCommand('10.4.34')).toBe('SHOW SLAVE STATUS');
		expect(replicaStatusCommand('10.5.2')).toBe('SHOW ALL SLAVES STATUS');
		expect(replicaStatusCommand('11.4.2')).toBe('SHOW REPLICA STATUS');
		expect(replicaStatusCommand(null)).toBe('SHOW SLAVE STATUS');
	});

	it('reads Galera and domain-server-seq GTID without failing closed', () => {
		const sql = replicationStatusSql('11.4.2', true);
		expect(sql).toContain('WSREP_FLOW_CONTROL_PAUSED');
		expect(sql).toContain('@@gtid_current_pos');
		expect(sql).toContain('@@gtid_binlog_pos');
		expect(sql).toContain('@@gtid_slave_pos');
		expect(sql).not.toContain('uuid');
		const executable = sql.replace(/--.*$/gm, '');
		expect(executable.toUpperCase()).not.toContain('SHOW');
		expect(sql).toContain('SHOW REPLICA STATUS');

		const standalone = replicationStatusSql('10.6.18', false);
		expect(standalone).not.toContain('WSREP_');
		expect(standalone).toContain('SHOW ALL SLAVES STATUS');
	});
});
