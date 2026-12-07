import { describe, expect, it } from 'vitest';
import { historySelect, systemTimeClause } from './mariadb-history';

describe('MariaDB system time', () => {
	it('is empty for the current row', () => {
		expect(systemTimeClause('', '')).toBe('');
		expect(historySelect('mysql', 'shop', 'orders', 100, 0, '', '')).toBe(
			'SELECT * FROM `shop`.`orders` LIMIT 100 OFFSET 0'
		);
	});

	it('uses AS OF for one timestamp', () => {
		expect(systemTimeClause('2016-10-09 08:07:06', '')).toBe(
			"FOR SYSTEM_TIME AS OF TIMESTAMP '2016-10-09 08:07:06'"
		);
	});

	it('uses BETWEEN when both ends are set', () => {
		expect(systemTimeClause('2016-10-09T08:07:06', '2016-10-09 09:00:00.120000')).toBe(
			"FOR SYSTEM_TIME BETWEEN TIMESTAMP '2016-10-09 08:07:06' AND TIMESTAMP '2016-10-09 09:00:00.120000'"
		);
	});

	it('rejects a time that is not a timestamp', () => {
		expect(() => systemTimeClause("2016-10-09'; DROP TABLE t; --", '')).toThrow('asOf');
		expect(() => systemTimeClause('', '2016-10-09 08:07:06')).toThrow('asOf');
	});
});
