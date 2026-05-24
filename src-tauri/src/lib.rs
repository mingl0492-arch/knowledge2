use base64::{engine::general_purpose, Engine as _};
use rusqlite::{params_from_iter, types::{Value as SqlValue, ValueRef}, Connection};
use serde_json::{Map, Number, Value as JsonValue};
use std::{env, fs, path::PathBuf, time::{SystemTime, UNIX_EPOCH}};

fn portable_data_dir() -> Result<PathBuf, String> {
    let exe = env::current_exe().map_err(|error| error.to_string())?;
    let exe_dir = exe
        .parent()
        .ok_or_else(|| "无法获取软件所在目录".to_string())?;
    let data_dir = exe_dir.join("data");
    fs::create_dir_all(&data_dir).map_err(|error| error.to_string())?;
    Ok(data_dir)
}

fn db_path() -> Result<PathBuf, String> {
    Ok(portable_data_dir()?.join("knowledge.db"))
}

fn open_db() -> Result<Connection, String> {
    let path = db_path()?;
    let conn = Connection::open(path).map_err(|error| error.to_string())?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")
        .map_err(|error| error.to_string())?;
    Ok(conn)
}

fn json_to_sql_value(value: JsonValue) -> SqlValue {
    match value {
        JsonValue::Null => SqlValue::Null,
        JsonValue::Bool(value) => SqlValue::Integer(if value { 1 } else { 0 }),
        JsonValue::Number(value) => {
            if let Some(value) = value.as_i64() {
                SqlValue::Integer(value)
            } else if let Some(value) = value.as_u64() {
                SqlValue::Integer(value as i64)
            } else {
                SqlValue::Real(value.as_f64().unwrap_or_default())
            }
        }
        JsonValue::String(value) => SqlValue::Text(value),
        other => SqlValue::Text(other.to_string()),
    }
}

fn sql_value_to_json(value: ValueRef<'_>) -> JsonValue {
    match value {
        ValueRef::Null => JsonValue::Null,
        ValueRef::Integer(value) => JsonValue::Number(Number::from(value)),
        ValueRef::Real(value) => Number::from_f64(value)
            .map(JsonValue::Number)
            .unwrap_or(JsonValue::Null),
        ValueRef::Text(value) => JsonValue::String(String::from_utf8_lossy(value).to_string()),
        ValueRef::Blob(value) => JsonValue::String(general_purpose::STANDARD.encode(value)),
    }
}

fn init_database() -> Result<(), String> {
    let conn = open_db()?;
    conn.execute_batch(include_str!("../migrations/001_initial.sql"))
        .map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
fn db_execute(sql: String, params: Vec<JsonValue>) -> Result<u64, String> {
    let conn = open_db()?;
    let params: Vec<SqlValue> = params.into_iter().map(json_to_sql_value).collect();
    let changed = conn
        .execute(&sql, params_from_iter(params.iter()))
        .map_err(|error| error.to_string())?;
    Ok(changed as u64)
}

#[tauri::command]
fn db_select(sql: String, params: Vec<JsonValue>) -> Result<Vec<Map<String, JsonValue>>, String> {
    let conn = open_db()?;
    let params: Vec<SqlValue> = params.into_iter().map(json_to_sql_value).collect();
    let mut stmt = conn.prepare(&sql).map_err(|error| error.to_string())?;
    let column_names: Vec<String> = stmt
        .column_names()
        .iter()
        .map(|name| name.to_string())
        .collect();

    let mut rows = stmt
        .query(params_from_iter(params.iter()))
        .map_err(|error| error.to_string())?;
    let mut output = Vec::new();

    while let Some(row) = rows.next().map_err(|error| error.to_string())? {
        let mut item = Map::new();
        for (index, name) in column_names.iter().enumerate() {
            let value = row.get_ref(index).map_err(|error| error.to_string())?;
            item.insert(name.clone(), sql_value_to_json(value));
        }
        output.push(item);
    }

    Ok(output)
}

#[tauri::command]
fn get_portable_data_dir() -> Result<String, String> {
    portable_data_dir().map(|path| path.to_string_lossy().to_string())
}

#[tauri::command]
fn save_image_asset(data_url: String, original_name: String) -> Result<String, String> {
    if !data_url.starts_with("data:image/") {
        return Err("只支持图片文件".into());
    }

    let (metadata, encoded) = data_url
        .split_once(',')
        .ok_or_else(|| "图片数据格式不正确".to_string())?;

    let mime = metadata
        .strip_prefix("data:")
        .and_then(|value| value.split_once(';').map(|(mime, _)| mime))
        .unwrap_or("image/png");

    let ext = match mime {
        "image/jpeg" | "image/jpg" => "jpg",
        "image/png" => "png",
        "image/gif" => "gif",
        "image/webp" => "webp",
        "image/bmp" => "bmp",
        "image/svg+xml" => "svg",
        _ => "png",
    };

    let bytes = general_purpose::STANDARD
        .decode(encoded)
        .map_err(|_| "图片解码失败".to_string())?;

    let assets_dir = portable_data_dir()?.join("assets");
    fs::create_dir_all(&assets_dir).map_err(|error| error.to_string())?;

    let original_stem = original_name
        .split(['/', '\\'])
        .last()
        .unwrap_or("image")
        .split('.')
        .next()
        .unwrap_or("image")
        .chars()
        .filter(|ch| ch.is_ascii_alphanumeric() || *ch == '-' || *ch == '_')
        .collect::<String>();

    let safe_stem = if original_stem.is_empty() { "image".to_string() } else { original_stem };
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| error.to_string())?
        .as_millis();
    let file_name = format!("{}_{}.{}", safe_stem, millis, ext);
    let file_path = assets_dir.join(file_name);

    fs::write(&file_path, bytes).map_err(|error| error.to_string())?;
    Ok(file_path.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    if let Err(error) = init_database() {
        panic!("数据库初始化失败: {}", error);
    }

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            db_execute,
            db_select,
            get_portable_data_dir,
            save_image_asset
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
