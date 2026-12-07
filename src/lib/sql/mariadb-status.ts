/** Read-only Galera and MariaDB GTID snapshot. Non-Galera nodes omit the wsrep columns. */
export function replicationStatusSql(
	release: string | null | undefined,
	galera = false
): string {
	const replica = replicaStatusCommand(release);
	const gtid = `SELECT 'gtid_current_pos' AS name, @@gtid_current_pos AS value
UNION ALL
SELECT 'gtid_binlog_pos', @@gtid_binlog_pos
UNION ALL
SELECT 'gtid_slave_pos', @@gtid_slave_pos`;
	const wsrep = galera
		? `SELECT VARIABLE_NAME, VARIABLE_VALUE
FROM information_schema.GLOBAL_STATUS
WHERE VARIABLE_NAME IN (
  'WSREP_READY',
  'WSREP_CLUSTER_SIZE',
  'WSREP_LOCAL_STATE_COMMENT',
  'WSREP_FLOW_CONTROL_PAUSED'
)
UNION ALL
`
		: '';
	return `-- ${replica} lists replica threads. It is not run here: a missing status is not an outage.
-- GTID values use MariaDB domain-server-seq.
${wsrep}${gtid}`;
}

export function replicaStatusCommand(release: string | null | undefined): string {
	if (releaseAtLeast(release, 11, 0)) return 'SHOW REPLICA STATUS';
	if (releaseAtLeast(release, 10, 5)) return 'SHOW ALL SLAVES STATUS';
	return 'SHOW SLAVE STATUS';
}

function releaseAtLeast(release: string | null | undefined, major: number, minor: number): boolean {
	const [maj = 0, min = 0] = (release ?? '').split('.').map((part) => Number(part) || 0);
	return maj > major || (maj === major && min >= minor);
}
