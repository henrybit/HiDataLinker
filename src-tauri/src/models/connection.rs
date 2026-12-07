use crate::error::{AppError, AppResult};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EngineKind {
    MySql,
    MariaDb,
    Postgres,
    SqlServer,
    Oracle,
}

impl EngineKind {
    pub fn parse(value: &str) -> AppResult<Self> {
        match value.trim().to_ascii_lowercase().as_str() {
            "" | "mysql" => Ok(Self::MySql),
            "mariadb" => Ok(Self::MariaDb),
            "postgres" | "postgresql" | "pgsql" => Ok(Self::Postgres),
            "mssql" | "sqlserver" | "sql_server" | "sql-server" => Ok(Self::SqlServer),
            "oracle" | "oracledb" => Ok(Self::Oracle),
            other => Err(AppError::msg(format!("unsupported engine: {other}"))),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::MySql => "mysql",
            Self::MariaDb => "mariadb",
            Self::Postgres => "postgres",
            Self::SqlServer => "mssql",
            Self::Oracle => "oracle",
        }
    }

    pub fn default_port(self) -> u16 {
        match self {
            Self::MySql | Self::MariaDb => 3306,
            Self::Postgres => 5432,
            Self::SqlServer => 1433,
            Self::Oracle => 1521,
        }
    }

    /// MariaDB speaks the MySQL protocol and shares its dump dialect.
    pub fn is_mysql_family(self) -> bool {
        matches!(self, Self::MySql | Self::MariaDb)
    }

    pub fn compatible_with(self, other: Self) -> bool {
        self == other || (self.is_mysql_family() && other.is_mysql_family())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionProfile {
    pub id: String,
    pub name: String,
    pub engine: String,
    pub host: String,
    pub port: u16,
    pub username: String,
    #[serde(default)]
    pub password: Option<String>,
    #[serde(default)]
    pub database: Option<String>,
    #[serde(default)]
    pub ssl_ca: Option<String>,
    #[serde(default)]
    pub ssl_cert: Option<String>,
    #[serde(default)]
    pub ssl_key: Option<String>,
    /// When true, SQL Server or Oracle validates the server certificate. Missing or false accepts it.
    #[serde(default)]
    pub ssl_verify: bool,
    /// Oracle release id, such as `11.2`. Empty negotiates the widest protocol range.
    #[serde(default)]
    pub oracle_version: Option<String>,
    /// `sid` connects by instance SID. Empty or `service` uses a service name.
    #[serde(default)]
    pub oracle_connect: Option<String>,
    /// Unzipped Instant Client folder that contains `oci.dll` directly.
    /// Used only below 12c R1. Empty searches PATH.
    #[serde(default)]
    pub oracle_instant_client: Option<String>,
    #[serde(default)]
    pub save_password: bool,
}

impl ConnectionProfile {
    pub fn sanitized(&self) -> Self {
        let mut clone = self.clone();
        if !clone.save_password {
            clone.password = None;
        }
        clone
    }

    pub fn engine_kind(&self) -> AppResult<EngineKind> {
        EngineKind::parse(&self.engine)
    }
}

/// Live MySQL-protocol server, detected from `VERSION()` rather than the dialog.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct ServerIdentity {
    /// `mariadb`, `mysql`, or `other`.
    pub product: String,
    /// Raw `VERSION()` string.
    pub version: String,
    pub version_comment: String,
    /// `major.minor.patch` used for capability thresholds. Empty when unknown.
    pub release: String,
    pub sequences: bool,
    pub system_versioning: bool,
    pub vector: bool,
    pub analyze_json: bool,
    pub global_priv: bool,
    pub galera: bool,
    /// `@@sql_mode` contains `ORACLE`.
    pub oracle_mode: bool,
    /// Account plugin from `mysql.global_priv` when that table is the privilege source.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub auth_plugin: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionListItem {
    #[serde(flatten)]
    pub profile: ConnectionProfile,
    pub connected: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub active_database: Option<String>,
    /// Filled for a connected MySQL-protocol session after the identity probe.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub server: Option<ServerIdentity>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ConnectResult {
    pub evicted_ids: Vec<String>,
}

fn default_engine() -> String {
    "mysql".into()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TestConnectionRequest {
    #[serde(default = "default_engine")]
    pub engine: String,
    pub host: String,
    pub port: u16,
    pub username: String,
    pub password: Option<String>,
    pub database: Option<String>,
    #[serde(default)]
    pub ssl_ca: Option<String>,
    #[serde(default)]
    pub ssl_cert: Option<String>,
    #[serde(default)]
    pub ssl_key: Option<String>,
    #[serde(default)]
    pub ssl_verify: bool,
    #[serde(default)]
    pub oracle_version: Option<String>,
    #[serde(default)]
    pub oracle_connect: Option<String>,
    /// Unzipped Instant Client folder that contains `oci.dll` directly.
    #[serde(default)]
    pub oracle_instant_client: Option<String>,
}

impl TestConnectionRequest {
    pub fn engine_kind(&self) -> AppResult<EngineKind> {
        EngineKind::parse(&self.engine)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_engine_aliases() {
        assert_eq!(EngineKind::parse("mysql").unwrap(), EngineKind::MySql);
        assert_eq!(EngineKind::parse("MariaDB").unwrap(), EngineKind::MariaDb);
        assert_eq!(EngineKind::MariaDb.as_str(), "mariadb");
        assert_eq!(EngineKind::MariaDb.default_port(), 3306);
        assert!(EngineKind::MySql.compatible_with(EngineKind::MariaDb));
        assert!(!EngineKind::MariaDb.compatible_with(EngineKind::Postgres));
        assert_eq!(
            EngineKind::parse("PostgreSQL").unwrap(),
            EngineKind::Postgres
        );
        assert_eq!(EngineKind::parse("pgsql").unwrap(), EngineKind::Postgres);
        assert_eq!(
            EngineKind::parse("sqlserver").unwrap(),
            EngineKind::SqlServer
        );
        assert_eq!(EngineKind::parse("Oracle").unwrap(), EngineKind::Oracle);
        assert!(EngineKind::parse("sqlite").is_err());
    }

    #[test]
    fn deserializes_profile_without_ssl_fields() {
        let json = r#"{
            "id":"1",
            "name":"local",
            "engine":"mysql",
            "host":"127.0.0.1",
            "port":3306,
            "username":"root",
            "savePassword":true
        }"#;
        let profile: ConnectionProfile = serde_json::from_str(json).unwrap();
        assert!(profile.ssl_ca.is_none());
        assert!(profile.ssl_cert.is_none());
        assert!(profile.ssl_key.is_none());
        assert!(!profile.ssl_verify);
        assert!(profile.oracle_version.is_none());
        assert!(profile.oracle_connect.is_none());
        assert!(profile.oracle_instant_client.is_none());
    }
}
