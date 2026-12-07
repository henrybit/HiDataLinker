use crate::models::ServerIdentity;

/// Product id stored on a live session. Dialog engine selection is not used.
pub const PRODUCT_MARIADB: &str = "mariadb";
pub const PRODUCT_MYSQL: &str = "mysql";
pub const PRODUCT_OTHER: &str = "other";

/// Classify a MySQL-protocol server from `VERSION()` and `@@version_comment`.
/// Capability flags follow MariaDB release thresholds. Galera and Oracle mode
/// stay off here; the live probe fills those in.
pub fn parse_server_identity(version: &str, comment: &str) -> ServerIdentity {
    let version = version.trim();
    let comment = comment.trim();
    let haystack = format!("{version}\n{comment}").to_ascii_lowercase();
    let product = if haystack.contains("mariadb") {
        PRODUCT_MARIADB
    } else if haystack.contains("tidb") {
        PRODUCT_OTHER
    } else {
        PRODUCT_MYSQL
    };
    let release = detected_release(version, product == PRODUCT_MARIADB);
    let mariadb = product == PRODUCT_MARIADB;
    ServerIdentity {
        product: product.to_string(),
        version: version.to_string(),
        version_comment: comment.to_string(),
        release: release.clone(),
        sequences: mariadb && release_at_least(&release, 10, 3, 0),
        system_versioning: mariadb && release_at_least(&release, 10, 3, 0),
        vector: mariadb && release_at_least(&release, 11, 7, 0),
        analyze_json: mariadb && release_at_least(&release, 10, 1, 0),
        global_priv: mariadb && release_at_least(&release, 10, 4, 0),
        galera: false,
        oracle_mode: false,
        auth_plugin: None,
    }
}

/// MariaDB may prefix the handshake version with `5.5.5-`. Prefer the 10+ triple.
fn detected_release(version: &str, mariadb: bool) -> String {
    let triples = version_triples(version);
    if mariadb {
        if let Some(release) = triples.iter().find(|item| item.0 >= 10) {
            return format_release(*release);
        }
    }
    triples
        .first()
        .map(|item| format_release(*item))
        .unwrap_or_default()
}

fn version_triples(version: &str) -> Vec<(u32, u32, u32)> {
    let bytes = version.as_bytes();
    let mut index = 0;
    let mut found = Vec::new();
    while index < bytes.len() {
        if !bytes[index].is_ascii_digit() {
            index += 1;
            continue;
        }
        let start = index;
        while index < bytes.len() && bytes[index].is_ascii_digit() {
            index += 1;
        }
        if index >= bytes.len() || bytes[index] != b'.' {
            continue;
        }
        let major: u32 = version[start..index].parse().unwrap_or(0);
        index += 1;
        let minor_start = index;
        while index < bytes.len() && bytes[index].is_ascii_digit() {
            index += 1;
        }
        if minor_start == index {
            continue;
        }
        let minor: u32 = version[minor_start..index].parse().unwrap_or(0);
        let mut patch = 0;
        if index < bytes.len() && bytes[index] == b'.' {
            index += 1;
            let patch_start = index;
            while index < bytes.len() && bytes[index].is_ascii_digit() {
                index += 1;
            }
            if patch_start != index {
                patch = version[patch_start..index].parse().unwrap_or(0);
            }
        }
        found.push((major, minor, patch));
    }
    found
}

fn format_release((major, minor, patch): (u32, u32, u32)) -> String {
    format!("{major}.{minor}.{patch}")
}

/// Marks from `SHOW CREATE TABLE`. System versioning and an application-time
/// period can both be present.
pub fn table_period_flags(ddl: &str) -> (bool, bool) {
    let upper = ddl.to_ascii_uppercase();
    let system = upper.contains("SYSTEM VERSIONING") || upper.contains("PERIOD FOR SYSTEM_TIME");
    let application = upper.match_indices("PERIOD FOR").any(|(index, _)| {
        let rest = upper[index + "PERIOD FOR".len()..].trim_start();
        !rest.starts_with("SYSTEM_TIME")
    });
    (system, application)
}

/// MariaDB-only clause in a dump statement. `None` when MySQL can run it.
pub fn mariadb_only_clause(sql: &str) -> Option<&'static str> {
    let upper = sql.to_ascii_uppercase();
    let tokens = upper.split_whitespace().collect::<Vec<_>>();
    if tokens.len() >= 2 && tokens[0] == "CREATE" && tokens[1] == "SEQUENCE" {
        return Some("SEQUENCE");
    }
    if tokens.len() >= 2 && tokens[0] == "ALTER" && tokens[1] == "SEQUENCE" {
        return Some("SEQUENCE");
    }
    if tokens.len() >= 2 && tokens[0] == "CREATE" && tokens[1] == "AGGREGATE" {
        return Some("AGGREGATE");
    }
    if upper.contains("SYSTEM VERSIONING") || upper.contains("PERIOD FOR SYSTEM_TIME") {
        return Some("SYSTEM VERSIONING");
    }
    if upper.contains("PERIOD FOR") {
        return Some("PERIOD");
    }
    if upper.contains(" VECTOR(") || upper.contains("\nVECTOR(") || upper.contains("\tVECTOR(") {
        return Some("VECTOR");
    }
    None
}

/// Whole-object statements MySQL cannot execute. Table DDL is left intact so
/// the warning still names the table; stripping clauses would leave invalid SQL.
pub fn skip_on_mysql(sql: &str) -> bool {
    matches!(
        mariadb_only_clause(sql),
        Some("SEQUENCE" | "AGGREGATE")
    )
}

pub fn notable_storage_engine(engine: &str) -> bool {
    matches!(
        engine.trim().to_ascii_lowercase().as_str(),
        "aria" | "columnstore" | "spider" | "connect" | "s3"
    )
}

fn release_at_least(release: &str, major: u32, minor: u32, patch: u32) -> bool {
    let mut parts = release.split('.');
    let left = (
        parts.next().and_then(|part| part.parse().ok()).unwrap_or(0),
        parts.next().and_then(|part| part.parse().ok()).unwrap_or(0),
        parts.next().and_then(|part| part.parse().ok()).unwrap_or(0),
    );
    left >= (major, minor, patch)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mariadb_11_4_keeps_vector_off() {
        let identity = parse_server_identity("11.4.2-MariaDB", "MariaDB Server");
        assert_eq!(identity.product, PRODUCT_MARIADB);
        assert_eq!(identity.release, "11.4.2");
        assert!(identity.sequences);
        assert!(identity.system_versioning);
        assert!(!identity.vector);
        assert!(identity.analyze_json);
        assert!(identity.global_priv);
        assert!(!identity.galera);
    }

    #[test]
    fn mariadb_11_7_enables_vector() {
        let identity = parse_server_identity("11.7.1-MariaDB", "MariaDB Server");
        assert!(identity.vector);
    }

    #[test]
    fn handshake_prefix_uses_the_real_mariadb_release() {
        let identity = parse_server_identity("5.5.5-10.2.44-MariaDB", "MariaDB Server");
        assert_eq!(identity.release, "10.2.44");
        assert!(!identity.sequences);
        assert!(!identity.global_priv);
        assert!(identity.analyze_json);
    }

    #[test]
    fn mariadb_10_3_has_sequences_without_global_priv() {
        let identity = parse_server_identity("10.3.39-MariaDB", "mariadb.org binary distribution");
        assert!(identity.sequences);
        assert!(identity.system_versioning);
        assert!(!identity.global_priv);
        assert!(!identity.vector);
    }

    #[test]
    fn mysql_has_no_mariadb_capabilities() {
        let identity = parse_server_identity("8.0.36", "MySQL Community Server - GPL");
        assert_eq!(identity.product, PRODUCT_MYSQL);
        assert_eq!(identity.release, "8.0.36");
        assert!(!identity.sequences);
        assert!(!identity.system_versioning);
        assert!(!identity.vector);
        assert!(!identity.analyze_json);
        assert!(!identity.global_priv);
    }

    #[test]
    fn period_flags_read_system_and_application_time() {
        let (system, application) = table_period_flags(
            "CREATE TABLE t (id INT, start TIMESTAMP(6) GENERATED ALWAYS AS ROW START,\n\
             end TIMESTAMP(6) GENERATED ALWAYS AS ROW END, PERIOD FOR SYSTEM_TIME(start, end),\n\
             valid_from DATE, valid_to DATE, PERIOD FOR valid(valid_from, valid_to)\n\
             ) WITH SYSTEM VERSIONING",
        );
        assert!(system);
        assert!(application);
        let (system_only, application_only) =
            table_period_flags("CREATE TABLE t (id INT) WITH SYSTEM VERSIONING");
        assert!(system_only);
        assert!(!application_only);
        assert_eq!(table_period_flags("CREATE TABLE t (id INT)"), (false, false));
    }

    #[test]
    fn mysql_target_flags_mariadb_only_sql() {
        assert_eq!(
            mariadb_only_clause("CREATE SEQUENCE `shop`.`ids`"),
            Some("SEQUENCE")
        );
        assert_eq!(
            mariadb_only_clause("CREATE AGGREGATE FUNCTION `shop`.`median`"),
            Some("AGGREGATE")
        );
        assert_eq!(
            mariadb_only_clause("CREATE TABLE t (id INT) WITH SYSTEM VERSIONING"),
            Some("SYSTEM VERSIONING")
        );
        assert_eq!(
            mariadb_only_clause("CREATE TABLE t (a DATE, b DATE, PERIOD FOR valid(a, b))"),
            Some("PERIOD")
        );
        assert_eq!(
            mariadb_only_clause("CREATE TABLE t (embedding VECTOR(4))"),
            Some("VECTOR")
        );
        assert_eq!(mariadb_only_clause("CREATE TABLE t (id INT)"), None);
        assert!(skip_on_mysql("CREATE SEQUENCE s"));
        assert!(!skip_on_mysql(
            "CREATE TABLE t (id INT) WITH SYSTEM VERSIONING"
        ));
    }

    #[test]
    fn notable_engines_are_the_mariadb_specific_ones() {
        assert!(notable_storage_engine("Aria"));
        assert!(notable_storage_engine("ColumnStore"));
        assert!(notable_storage_engine("Spider"));
        assert!(notable_storage_engine("CONNECT"));
        assert!(notable_storage_engine("S3"));
        assert!(!notable_storage_engine("InnoDB"));
        assert!(!notable_storage_engine("MyISAM"));
    }

    #[test]
    fn tidb_is_other_and_not_mariadb() {
        let identity = parse_server_identity("8.0.11-TiDB-v7.5.0", "TiDB Server");
        assert_eq!(identity.product, PRODUCT_OTHER);
        assert!(!identity.sequences);
        assert!(!identity.vector);
    }
}
