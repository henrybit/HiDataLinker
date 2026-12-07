use std::error::Error as StdError;

use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("{0}")]
    Message(String),
    #[error("connection not found: {0}")]
    NotConnected(String),
    #[error("profile not found: {0}")]
    ProfileNotFound(String),
    #[error(transparent)]
    Mysql(#[from] mysql_async::Error),
    #[error(transparent)]
    Postgres(#[from] tokio_postgres::Error),
    #[error(transparent)]
    SqlServer(#[from] tiberius::error::Error),
    #[error(transparent)]
    Oracle(#[from] oracle_rs::Error),
    /// Official ODPI-C binding (`oracle` crate), used below 12c R1.
    #[error(transparent)]
    Odpi(#[from] oracle::Error),
    #[error("{0}")]
    PgPool(String),
    #[error(transparent)]
    Io(#[from] std::io::Error),
    #[error(transparent)]
    Json(#[from] serde_json::Error),
}

impl AppError {
    pub fn msg(text: impl Into<String>) -> Self {
        Self::Message(text.into())
    }

    /// Human-readable message for the UI / IPC layer.
    ///
    /// `tokio_postgres::Error`'s Display for SQL failures is only `"db error"`;
    /// the real Postgres text lives on the nested `DbError`.
    pub fn user_message(&self) -> String {
        match self {
            Self::Postgres(error) => format_postgres_error(error),
            Self::Oracle(error) => with_sources(error),
            Self::Odpi(error) => with_sources(error),
            Self::Mysql(error) => clarify_mysql_auth(with_sources(error)),
            Self::SqlServer(error) => with_sources(error),
            Self::Io(error) => with_sources(error),
            other => other.to_string(),
        }
    }
}

/// Name MariaDB auth plugins when the driver only reports a protocol failure.
/// Leaves the message unchanged when no plugin name is present.
pub fn clarify_mysql_auth(message: String) -> String {
    let Some(plugin) = auth_plugin_label(&message) else {
        return message;
    };
    if message.contains("is not supported by this client") {
        return message;
    }
    format!("MariaDB authentication plugin `{plugin}` is not supported by this client. {message}")
}

fn auth_plugin_label(message: &str) -> Option<&'static str> {
    const PLUGINS: &[(&str, &str)] = &[
        ("client_ed25519", "ed25519"),
        ("ed25519", "ed25519"),
        ("unix_socket", "unix_socket"),
        ("auth_gssapi_client", "gssapi"),
        ("auth_gssapi", "gssapi"),
        ("gssapi", "gssapi"),
        ("auth_pam", "pam"),
        ("pam", "pam"),
    ];
    let lower = message.to_ascii_lowercase();
    PLUGINS
        .iter()
        .find(|(needle, _)| has_plugin_token(&lower, needle))
        .map(|(_, label)| *label)
}

fn has_plugin_token(message: &str, needle: &str) -> bool {
    message.match_indices(needle).any(|(index, _)| {
        let before = index
            .checked_sub(1)
            .and_then(|pos| message.as_bytes().get(pos).copied())
            .unwrap_or(b' ');
        let after = message
            .as_bytes()
            .get(index + needle.len())
            .copied()
            .unwrap_or(b' ');
        !is_ident_byte(before) && !is_ident_byte(after)
    })
}

fn is_ident_byte(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'_'
}

fn with_sources(error: &dyn StdError) -> String {
    let mut message = error.to_string();
    let mut current = error.source();
    while let Some(source) = current {
        let text = source.to_string();
        if !text.is_empty() && !message.contains(&text) {
            message.push_str(": ");
            message.push_str(&text);
        }
        current = source.source();
    }
    message
}

fn format_postgres_error(error: &tokio_postgres::Error) -> String {
    if let Some(db) = error.as_db_error() {
        let mut message = db.to_string();
        let code = db.code().code();
        if !code.is_empty() {
            message.push_str(" (");
            message.push_str(code);
            message.push(')');
        }
        return message;
    }

    let mut message = error.to_string();
    let mut current = StdError::source(error);
    while let Some(source) = current {
        message.push_str(": ");
        message.push_str(&source.to_string());
        current = source.source();
    }
    message
}

impl From<deadpool_postgres::PoolError> for AppError {
    fn from(error: deadpool_postgres::PoolError) -> Self {
        match error {
            deadpool_postgres::PoolError::Backend(error) => Self::Postgres(error),
            other => Self::PgPool(other.to_string()),
        }
    }
}

impl From<deadpool_postgres::CreatePoolError> for AppError {
    fn from(error: deadpool_postgres::CreatePoolError) -> Self {
        Self::PgPool(error.to_string())
    }
}

impl Serialize for AppError {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.user_message())
    }
}

pub type AppResult<T> = Result<T, AppError>;

#[cfg(test)]
mod tests {
    use super::clarify_mysql_auth;

    #[test]
    fn names_mariadb_auth_plugins_and_leaves_other_errors() {
        let unix = clarify_mysql_auth(
            "Driver error: `Unknown authentication plugin `unix_socket'.`".into(),
        );
        assert!(unix.contains("authentication plugin `unix_socket`"));
        assert!(unix.contains("Unknown authentication plugin"));

        let ed = clarify_mysql_auth("Unknown authentication plugin `client_ed25519'.".into());
        assert!(ed.contains("plugin `ed25519`"));

        let pam = clarify_mysql_auth("ERROR 1524 (HY000): Plugin 'auth_pam' is not loaded".into());
        assert!(pam.contains("plugin `pam`"));

        let gss = clarify_mysql_auth("auth_gssapi_client: server closed the handshake".into());
        assert!(gss.contains("plugin `gssapi`"));

        let plain = clarify_mysql_auth("Input/output error: connection refused".into());
        assert_eq!(plain, "Input/output error: connection refused");
    }
}
