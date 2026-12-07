use super::identity::table_period_flags;
use super::{extract_ddl, qualify};
use crate::error::AppResult;
use crate::models::{HealthFinding, HealthSeverity, SchemaHealthReport, ServerIdentity};
use mysql_async::prelude::*;
use mysql_async::{Conn, Row};
use std::collections::HashSet;
use std::time::Instant;

const RULES: &[&str] = &[
    "utf8_charset",
    "nontransactional_engine",
    "missing_primary_key",
    "system_version_unpartitioned",
    "oracle_sql_mode",
];

const LARGE_TABLE: u64 = 1024 * 1024 * 1024;

pub(super) async fn schema_health(
    conn: &mut Conn,
    schema: &str,
    identity: &ServerIdentity,
) -> AppResult<SchemaHealthReport> {
    let started = Instant::now();
    let mut findings = Vec::new();
    utf8_charset(conn, schema, &mut findings).await?;
    nontransactional_engine(conn, schema, &mut findings).await?;
    missing_primary_key(conn, schema, &mut findings).await?;
    if identity.system_versioning {
        system_version_unpartitioned(conn, schema, &mut findings).await?;
    }
    if identity.oracle_mode {
        findings.push(finding(
            "oracle_sql_mode",
            HealthSeverity::Info,
            schema,
            "@@sql_mode contains ORACLE",
            None,
        ));
    }
    Ok(SchemaHealthReport {
        findings,
        rules_checked: RULES.iter().map(|rule| (*rule).to_string()).collect(),
        stats_reset: None,
        duration_ms: started.elapsed().as_millis() as u64,
    })
}

async fn utf8_charset(conn: &mut Conn, schema: &str, out: &mut Vec<HealthFinding>) -> AppResult<()> {
    let rows: Vec<String> = conn
        .exec(
            "SELECT DISTINCT TABLE_NAME
             FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = ? AND CHARACTER_SET_NAME IN ('utf8', 'utf8mb3')
             ORDER BY TABLE_NAME",
            (schema,),
        )
        .await?;
    for name in rows.into_iter().take(50) {
        out.push(finding(
            "utf8_charset",
            HealthSeverity::Warning,
            name.clone(),
            "utf8 / utf8mb3 stores at most three bytes per character",
            Some(format!(
                "ALTER TABLE {} CONVERT TO CHARACTER SET utf8mb4",
                qualify(schema, &name)
            )),
        ));
    }
    Ok(())
}

async fn nontransactional_engine(
    conn: &mut Conn,
    schema: &str,
    out: &mut Vec<HealthFinding>,
) -> AppResult<()> {
    let rows: Vec<(String, String)> = conn
        .exec(
            "SELECT TABLE_NAME, ENGINE
             FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'
               AND UPPER(ENGINE) IN ('MYISAM', 'ARIA')
             ORDER BY TABLE_NAME",
            (schema,),
        )
        .await?;
    for (name, engine) in rows.into_iter().take(50) {
        out.push(finding(
            "nontransactional_engine",
            HealthSeverity::Warning,
            name.clone(),
            format!("{engine} does not run transactions"),
            Some(format!(
                "ALTER TABLE {} ENGINE=InnoDB",
                qualify(schema, &name)
            )),
        ));
    }
    Ok(())
}

async fn missing_primary_key(
    conn: &mut Conn,
    schema: &str,
    out: &mut Vec<HealthFinding>,
) -> AppResult<()> {
    let rows: Vec<String> = conn
        .exec(
            "SELECT t.TABLE_NAME
             FROM information_schema.TABLES t
             WHERE t.TABLE_SCHEMA = ? AND t.TABLE_TYPE = 'BASE TABLE'
               AND NOT EXISTS (
                 SELECT 1 FROM information_schema.STATISTICS s
                 WHERE s.TABLE_SCHEMA = t.TABLE_SCHEMA
                   AND s.TABLE_NAME = t.TABLE_NAME
                   AND s.INDEX_NAME = 'PRIMARY'
               )
             ORDER BY t.TABLE_NAME",
            (schema,),
        )
        .await?;
    for name in rows.into_iter().take(50) {
        out.push(finding(
            "missing_primary_key",
            HealthSeverity::Warning,
            name,
            "no primary key",
            None,
        ));
    }
    Ok(())
}

async fn system_version_unpartitioned(
    conn: &mut Conn,
    schema: &str,
    out: &mut Vec<HealthFinding>,
) -> AppResult<()> {
    let rows: Vec<(String, Option<u64>, Option<String>)> = conn
        .exec(
            "SELECT TABLE_NAME, DATA_LENGTH, CREATE_OPTIONS
             FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'
               AND DATA_LENGTH > ?
             ORDER BY DATA_LENGTH DESC",
            (schema, LARGE_TABLE),
        )
        .await?;
    let partitioned: HashSet<String> = conn
        .exec::<String, _, _>(
            "SELECT DISTINCT TABLE_NAME
             FROM information_schema.PARTITIONS
             WHERE TABLE_SCHEMA = ? AND PARTITION_NAME IS NOT NULL",
            (schema,),
        )
        .await
        .unwrap_or_default()
        .into_iter()
        .collect();
    for (name, _size, options) in rows.into_iter().take(20) {
        if partitioned.contains(&name) {
            continue;
        }
        if options
            .unwrap_or_default()
            .to_ascii_lowercase()
            .contains("partition")
        {
            continue;
        }
        let sql = format!("SHOW CREATE TABLE {}", qualify(schema, &name));
        let Ok(Some(row)) = conn.query_first::<Row, _>(sql).await else {
            continue;
        };
        let Ok(ddl) = extract_ddl(&row) else {
            continue;
        };
        let (system, _) = table_period_flags(&ddl);
        if !system {
            continue;
        }
        out.push(finding(
            "system_version_unpartitioned",
            HealthSeverity::Info,
            name.clone(),
            "system-versioned table is larger than 1 GiB and has no partitions",
            Some(format!(
                "-- partition {} by SYSTEM_TIME before history grows further",
                qualify(schema, &name)
            )),
        ));
    }
    Ok(())
}

fn finding(
    rule: &str,
    severity: HealthSeverity,
    object: impl Into<String>,
    facts: impl Into<String>,
    fix_sql: Option<String>,
) -> HealthFinding {
    HealthFinding {
        rule: rule.to_string(),
        severity,
        object: object.into(),
        facts: facts.into(),
        fix_sql,
    }
}
