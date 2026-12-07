use mysql_async::{consts::ColumnType, Row, Value};

pub use crate::db::sql::statement_kind;

const BINARY_CHARSET: u16 = 63;

pub fn row_to_strings(row: &Row) -> Vec<Option<String>> {
    let columns = row.columns_ref();
    (0..row.len())
        .map(|index| {
            let value = row.as_ref(index)?;
            let column = columns.get(index);
            Some(match (column, value) {
                (Some(column), Value::Bytes(bytes)) => format_typed_bytes(
                    column.column_type(),
                    column.column_length(),
                    column.character_set(),
                    bytes,
                ),
                (_, other) => value_to_display(other)?,
            })
        })
        .collect()
}

/// MariaDB sends UUID / INET / VECTOR as raw bytes. `column_length` is the
/// display width, which keeps BINARY(n) and BLOB on the hex path.
pub fn format_typed_bytes(
    column_type: ColumnType,
    column_length: u32,
    charset: u16,
    bytes: &[u8],
) -> String {
    if column_type == ColumnType::MYSQL_TYPE_VECTOR {
        if let Some(vector) = format_vector(bytes) {
            return vector;
        }
    }
    if charset == BINARY_CHARSET {
        if bytes.len() == 16 && column_length == 36 {
            return format_uuid(bytes);
        }
        if bytes.len() == 4 && column_length == 15 {
            return format_inet4(bytes);
        }
        if bytes.len() == 16 && (column_length == 39 || column_length == 45) {
            return std::net::Ipv6Addr::from(bytes_16(bytes)).to_string();
        }
    }
    bytes_to_string(bytes)
}

fn format_vector(bytes: &[u8]) -> Option<String> {
    if bytes.is_empty() || bytes.len() % 4 != 0 {
        return None;
    }
    if std::str::from_utf8(bytes).is_ok() {
        return None;
    }
    let values = bytes
        .chunks_exact(4)
        .map(|chunk| f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]))
        .map(|value| {
            if value.fract() == 0.0 && value.is_finite() {
                format!("{value:.0}")
            } else {
                format!("{value}")
            }
        })
        .collect::<Vec<_>>()
        .join(", ");
    Some(format!("[{values}]"))
}

fn format_uuid(bytes: &[u8]) -> String {
    let hex = bytes
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    format!(
        "{}-{}-{}-{}-{}",
        &hex[0..8],
        &hex[8..12],
        &hex[12..16],
        &hex[16..20],
        &hex[20..32]
    )
}

fn format_inet4(bytes: &[u8]) -> String {
    bytes
        .iter()
        .map(|byte| byte.to_string())
        .collect::<Vec<_>>()
        .join(".")
}

fn bytes_16(bytes: &[u8]) -> [u8; 16] {
    let mut out = [0; 16];
    out.copy_from_slice(bytes);
    out
}

pub fn value_to_display(value: &Value) -> Option<String> {
    match value {
        Value::NULL => None,
        Value::Bytes(bytes) => Some(bytes_to_string(bytes)),
        Value::Int(v) => Some(v.to_string()),
        Value::UInt(v) => Some(v.to_string()),
        Value::Float(v) => Some(v.to_string()),
        Value::Double(v) => Some(v.to_string()),
        Value::Date(year, month, day, hour, minute, second, micros) => Some(format!(
            "{year:04}-{month:02}-{day:02} {hour:02}:{minute:02}:{second:02}{}",
            if *micros > 0 {
                format!(".{micros:06}")
            } else {
                String::new()
            }
        )),
        Value::Time(neg, days, hour, minute, second, micros) => {
            let sign = if *neg { "-" } else { "" };
            Some(format!(
                "{sign}{days} {hour:02}:{minute:02}:{second:02}{}",
                if *micros > 0 {
                    format!(".{micros:06}")
                } else {
                    String::new()
                }
            ))
        }
    }
}

fn bytes_to_string(bytes: &[u8]) -> String {
    match std::str::from_utf8(bytes) {
        Ok(text) => text.to_string(),
        Err(_) => {
            let preview = bytes.iter().take(32).copied().collect::<Vec<_>>();
            let hex = preview
                .iter()
                .map(|byte| format!("{byte:02X}"))
                .collect::<Vec<_>>()
                .join(" ");
            if bytes.len() > 32 {
                format!("0x{hex}… ({} bytes)", bytes.len())
            } else {
                format!("0x{hex}")
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use mysql_async::consts::ColumnType;
    use super::*;

    #[test]
    fn classifies_sql_kind() {
        assert_eq!(statement_kind("  select 1"), "query");
        assert_eq!(statement_kind("INSERT INTO t VALUES (1)"), "insert");
        assert_eq!(statement_kind("drop table t"), "drop");
    }

    #[test]
    fn formats_mariadb_uuid_inet_and_vector() {
        let uuid = format_typed_bytes(
            ColumnType::MYSQL_TYPE_STRING,
            36,
            63,
            &[
                0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66,
                0x77, 0x88,
            ],
        );
        assert_eq!(uuid, "12345678-9abc-def0-1122-334455667788");

        let inet4 = format_typed_bytes(ColumnType::MYSQL_TYPE_STRING, 15, 63, &[8, 8, 8, 8]);
        assert_eq!(inet4, "8.8.8.8");

        let inet6 = format_typed_bytes(
            ColumnType::MYSQL_TYPE_STRING,
            39,
            63,
            &[0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
        );
        assert_eq!(inet6, "2001:db8::1");

        let vector = format_typed_bytes(
            ColumnType::MYSQL_TYPE_VECTOR,
            8,
            63,
            &1.5f32.to_le_bytes().into_iter().chain(2.0f32.to_le_bytes()).collect::<Vec<_>>(),
        );
        assert_eq!(vector, "[1.5, 2]");

        let binary = format_typed_bytes(ColumnType::MYSQL_TYPE_STRING, 4, 63, &[0xff, 2, 3, 4]);
        assert_eq!(binary, "0xFF 02 03 04");
    }

    #[test]
    fn renders_null_and_numbers() {
        assert_eq!(value_to_display(&Value::NULL), None);
        assert_eq!(value_to_display(&Value::Int(42)), Some("42".into()));
        assert_eq!(
            value_to_display(&Value::Bytes(b"hello".to_vec())),
            Some("hello".into())
        );
    }
}
