//! An isolated, bundled window. The remote Mini App can only open it.
//! Local values never cross the navigation bridge or enter the WebView URL.
use crate::local_routes::{self, Routes};
use serde_json::{json, Value};
use std::collections::BTreeSet;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub const LABEL: &str = "local-routes";
const FILE: &str = "direct-routes-v1.json";
const OS: &str = std::env::consts::OS;

pub fn saved() -> Routes {
    crate::data_path(FILE)
        .and_then(|path| {
            if std::fs::symlink_metadata(&path).ok()?.file_type().is_file()
                && std::fs::metadata(&path).ok()?.len() <= 65536
            {
                Routes::parse(&std::fs::read(path).ok()?, OS)
            } else {
                None
            }
        })
        .unwrap_or_default()
}

pub fn open(app: &AppHandle) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window(LABEL) {
        window.show()?;
        return window.set_focus();
    }
    WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("routes.html".into()))
        .title("INSELLERS VPN")
        .inner_size(460.0, 670.0)
        .min_inner_size(320.0, 360.0)
        .on_navigation(local_routes::editor_url)
        .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
        .build()?;
    Ok(())
}

fn apps_supported() -> bool {
    crate::tun::supported() && !crate::pref("tun_off")
}

fn running_apps() -> BTreeSet<String> {
    use sysinfo::{ProcessRefreshKind, RefreshKind, System, UpdateKind};
    if !apps_supported() {
        return BTreeSet::new();
    }
    let exe = ProcessRefreshKind::new().with_exe(UpdateKind::OnlyIfNotSet);
    let system = System::new_with_specifics(RefreshKind::new().with_processes(exe));
    system
        .processes()
        .values()
        .filter_map(|p| {
            let path = p.exe()?;
            let text = path.to_str()?;
            (local_routes::eligible(text, OS) && path.is_file()).then(|| text.to_owned())
        })
        .collect()
}

#[tauri::command]
pub async fn edit_routes(window: WebviewWindow, action: String, data: Value) -> Result<Value, ()> {
    if window.label() != LABEL || !window.url().is_ok_and(|u| local_routes::editor_url(&u)) {
        return Err(());
    }
    match action.as_str() {
        "load" => {
            let routes = saved();
            let lang = crate::pref_lang();
            let t = |s| crate::tr(&lang, s);
            Ok(json!({
                "lang":lang,"light":crate::pref("theme_light"),
                "sites":routes.sites,"apps":routes.apps,"supported":apps_supported(),
                "maxSites":local_routes::MAX_SITES,"maxApps":local_routes::MAX_APPS,
                "text":{
                    "title":t("Сайты и приложения без VPN"),
                    "sites":t("Сайты"),"apps":t("Приложения"),
                    "siteNote":t("Только точные домены. Скрытые имена и служебные адреса не исключаются. Правила защиты имеют приоритет. Снимите галочку для удаления."),
                    "appNote":t("Только в режиме TUN на Windows и macOS. В режиме системного прокси исключения приложений недоступны."),
                    "choose":t("Выберите запущенную программу. Трафик выбранного файла пойдёт без VPN. Вспомогательные процессы с другими путями сохранят защиту."),
                    "invalid":t("Введите домен, например drive.google.com"), "limit":t("Достигнут лимит"),
                    "add":t("Добавить"),"save":t("Сохранить"),"cancel":t("Отмена"),"close":t("Закрыть"),
                    "failure":t("Не удалось сохранить настройки"),"unavailable":t("Недоступно"),
                    "done":t("Сохранено на устройстве. Переподключите VPN, чтобы применить изменения.")
                }
            }))
        }
        "apps" => Ok(json!(running_apps())),
        "domain" => Ok(json!(local_routes::domain(data.as_str().ok_or(())?))),
        "save" => {
            let parsed = Routes::parse(&serde_json::to_vec(&data).map_err(|_| ())?, OS).ok_or(())?;
            let old = saved();
            if !parsed.apps.is_subset(&old.apps) {
                let running = running_apps();
                if parsed
                    .apps
                    .difference(&old.apps)
                    .any(|p| !running.contains(p))
                {
                    return Err(());
                }
            }
            let clean = json!({"sites":parsed.sites,"apps":parsed.apps});
            if !crate::write_private(&crate::data_path(FILE).ok_or(())?, &clean.to_string()) {
                return Err(());
            }
            Ok(json!(true))
        }
        "close" => {
            window.close().map_err(|_| ())?;
            Ok(Value::Null)
        }
        _ => Err(()),
    }
}
