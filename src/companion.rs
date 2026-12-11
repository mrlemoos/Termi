//! Owns the TypeScript/AppKit companion and reads its artwork palette.

use std::os::unix::fs::DirBuilderExt;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

pub struct Companion {
    child: Option<Child>,
    directory: PathBuf,
    polled: Instant,
    palette: Option<[[u8; 3]; 3]>,
    tasks: String,
    avatar_updated: Instant,
    avatar_context: eframe::egui::Context,
    avatar_wire: String,
    sessions: String,
    session_updated: Instant,
    session_sampled: Instant,
    revision: u64,
    consumed: Vec<String>,
    session_tokens: std::collections::HashMap<u64, (String, String)>,
}

fn parse_palette(text: &str) -> Option<[[u8; 3]; 3]> {
    let values: Vec<u8> = text
        .split_whitespace()
        .map(str::parse)
        .collect::<Result<_, _>>()
        .ok()?;
    let values: [u8; 9] = values.try_into().ok()?;
    Some([
        [values[0], values[1], values[2]],
        [values[3], values[4], values[5]],
        [values[6], values[7], values[8]],
    ])
}

impl Companion {
    pub fn start() -> Self {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let directory =
            std::env::temp_dir().join(format!("termi-companion-{}-{nonce}", std::process::id()));
        let mut companion = Self {
            child: None,
            directory,
            polled: Instant::now(),
            palette: None,
            tasks: String::new(),
            avatar_updated: Instant::now() - Duration::from_secs(1),
            avatar_context: Default::default(),
            avatar_wire: String::new(),
            sessions: String::new(),
            session_updated: Instant::now() - Duration::from_secs(2),
            session_sampled: Instant::now() - Duration::from_secs(2),
            revision: 0,
            consumed: Vec::new(),
            session_tokens: Default::default(),
        };
        let launch = || -> std::io::Result<Child> {
            std::fs::DirBuilder::new()
                .mode(0o700)
                .create(&companion.directory)?;
            let script = companion.directory.join("companion.js");
            std::fs::write(&script, include_str!("../companion/generated/companion.js"))?;
            Command::new("/usr/bin/osascript")
                .args(["-l", "JavaScript"])
                .arg(script)
                .arg(&companion.directory)
                .arg(std::process::id().to_string())
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .spawn()
        };
        match launch() {
            Ok(child) => companion.child = Some(child),
            Err(error) => eprintln!("termi: companion could not start: {error}"),
        }
        companion
    }

    pub fn palette(&mut self) -> Option<[[u8; 3]; 3]> {
        if self.polled.elapsed() >= Duration::from_millis(500) {
            self.polled = Instant::now();
            self.palette = if self
                .child
                .as_mut()
                .is_some_and(|child| matches!(child.try_wait(), Ok(None)))
            {
                std::fs::read_to_string(self.directory.join("palette"))
                    .ok()
                    .and_then(|s| parse_palette(&s))
            } else {
                None
            };
        }
        self.palette
    }

    pub fn publish_tasks(&mut self, active: Option<u64>, tasks: &[(u64, crate::agent::State)]) {
        use crate::agent::State;
        let mut wire = format!("active {}\n", active.unwrap_or(0));
        for (id, state) in tasks {
            let status = match state { State::Working => "working", State::NeedsInput => "waiting", State::Idle => "idle" };
            wire.push_str(&format!("{id} {status}\n"));
        }
        if wire != self.tasks && self.write_atomic("tasks", &wire).is_ok() { self.tasks = wire; }
    }

    pub fn publish_sessions(&mut self, tabs: &[crate::term::Tab], speech: bool) {
        use crate::agent::State;
        if self.session_sampled.elapsed() < Duration::from_millis(250) { return; }
        self.session_sampled = Instant::now();
        self.session_tokens.retain(|id, _| tabs.iter().any(|tab| tab.id == *id && tab.agent.is_some()));
        let sessions: Vec<_> = tabs.iter().filter_map(|tab| {
            let agent = tab.agent?;
            let mut session = serde_json::json!({"id":tab.id.to_string(), "agent":agent.name(),
                "label":tab.label(), "cwd":tab.cwd.to_string_lossy(), "done":tab.done,
                "state":match tab.state {State::Working => "working", State::NeedsInput => "waiting", State::Idle => "idle"},
                "screen": if tab.live_screen() {tab.screen_text()} else {String::new()},
                "foreground":tab.foreground_id(), "command":tab.cmd});
            let content = session.to_string();
            if self.session_tokens.get(&tab.id).is_none_or(|(before, _)| before != &content) {
                self.revision += 1;
                self.session_tokens.insert(tab.id, (content, self.revision.to_string()));
            }
            session["token"] = self.session_tokens[&tab.id].1.clone().into();
            Some(session)
        }).collect();
        let content = serde_json::json!({"sessions":sessions,"speech":speech}).to_string();
        if content == self.sessions && self.session_updated.elapsed() < Duration::from_millis(500) { return; }
        let updated = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();
        let wire = serde_json::json!({"sessions":sessions,"updated":updated,"speech":speech}).to_string();
        if self.write_atomic("sessions", &wire).is_ok() {
            self.sessions = content;
            self.session_updated = Instant::now();
        }
    }

    /// Consume once, then recheck the foreground process and exact live screen before typing.
    pub fn take_action(&mut self, tabs: &mut [crate::term::Tab]) -> Option<u64> {
        let path = self.directory.join("action");
        let text = std::fs::read_to_string(&path).ok()?;
        std::fs::remove_file(path).ok()?;
        let action: serde_json::Value = serde_json::from_str(&text).ok()?;
        let result = self.apply_action(&action, tabs);
        if action["kind"] == "respond" {
            let _ = self.write_atomic("action-result", &serde_json::json!({
                "token":action["token"], "sent":result.is_some()
            }).to_string());
        }
        result.flatten()
    }

    fn apply_action(&mut self, action: &serde_json::Value, tabs: &mut [crate::term::Tab]) -> Option<Option<u64>> {
        let id = action["id"].as_str()?.parse::<u64>().ok()?;
        let tab = tabs.iter_mut().find(|tab| tab.id == id)?;
        if action["kind"] == "focus" { return Some(Some(id)); }
        let token = action["token"].as_str()?;
        if action["kind"] != "respond"
            || self.consumed.iter().any(|entry| entry == token)
            || self.session_updated.elapsed() > Duration::from_millis(1500) { return None; }
        let published: serde_json::Value = serde_json::from_str(&self.sessions).ok()?;
        let session = published["sessions"].as_array()?.iter().find(|session| session["id"] == id.to_string())?;
        if session["token"] != token { return None; }
        tab.poll();
        let screen = tab.screen_text();
        if !tab.live_screen() { return None; }
        let live = serde_json::json!({"id":tab.id.to_string(), "agent":tab.agent.map(|a| a.name()),
            "foreground":tab.foreground_id(),"command":tab.cmd,"screen":screen,
            "state":if tab.state == crate::agent::State::NeedsInput {"waiting"} else {"other"}});
        let keys = response_keys(action, session, &live)?;
        self.consumed.push(token.to_owned());
        if self.consumed.len() > 64 { self.consumed.remove(0); }
        tab.write(keys.as_bytes());
        Some(None)
    }

    fn write_atomic(&self, name: &str, data: &str) -> std::io::Result<()> {
        let pending = self.directory.join(format!("{name}.pending"));
        std::fs::write(&pending, data)?;
        std::fs::rename(pending, self.directory.join(name))
    }

    pub fn needs_avatar(&self) -> bool {
        self.child.is_some() && self.avatar_updated.elapsed() >= Duration::from_millis(50)
    }

    pub fn avatar_context(&self) -> eframe::egui::Context { self.avatar_context.clone() }

    pub fn publish_avatar(&mut self, wire: &str) {
        self.avatar_updated = Instant::now();
        if wire != self.avatar_wire && self.write_atomic("avatar", wire).is_ok() { self.avatar_wire = wire.to_owned(); }
    }
}

fn response_keys<'a>(action: &'a serde_json::Value, published: &serde_json::Value, live: &serde_json::Value) -> Option<&'a str> {
    let keys = action["keys"].as_str()?;
    if !valid_response(keys) || live["state"] != "waiting" || action["id"] != live["id"]
        || action["token"] != published["token"] || action["screen"] != live["screen"]
        || !["id", "agent", "foreground", "command", "screen"].iter().all(|key| published[key] == live[key]) { return None; }
    Some(keys)
}

fn valid_response(keys: &str) -> bool {
    let Some(movement) = keys.strip_suffix('\r') else { return false; };
    movement.len() <= 24 && (movement.is_empty()
        || movement.as_bytes().chunks(3).all(|key| key == b"\x1b[A")
        || movement.as_bytes().chunks(3).all(|key| key == b"\x1b[B"))
}

/// Drawing commands come directly from the tab painter, including its animation phase.
pub fn avatar_commands(id: u64, shapes: &[eframe::egui::epaint::ClippedShape]) -> String {
    use eframe::egui::Shape;
    use serde_json::json;
    let colour = |c: eframe::egui::Color32| c.to_srgba_unmultiplied();
    let commands: Vec<_> = shapes.iter().filter_map(|s| match &s.shape {
        Shape::Rect(r) => Some(json!({"kind":"rect","x":r.rect.min.x,"y":r.rect.min.y,
            "w":r.rect.width(),"h":r.rect.height(),"radius":r.corner_radius.nw,
            "fill":colour(r.fill),"stroke":colour(r.stroke.color),"lineWidth":r.stroke.width})),
        Shape::Circle(c) => Some(json!({"kind":"circle","x":c.center.x,"y":c.center.y,"radius":c.radius,
            "fill":colour(c.fill),"stroke":colour(c.stroke.color),"lineWidth":c.stroke.width})),
        Shape::LineSegment {points,stroke} => Some(json!({"kind":"line",
            "points":points.map(|p| [p.x,p.y]),"stroke":colour(stroke.color),"lineWidth":stroke.width})),
        Shape::Path(p) => Some(json!({"kind":"path","points":p.points.iter().map(|p| [p.x,p.y]).collect::<Vec<_>>(),
            "fill":colour(p.fill)})),
        _ => None,
    }).collect();
    json!({"id":id.to_string(),"width":32,"height":22,"commands":commands}).to_string()
}

impl Drop for Companion {
    fn drop(&mut self) {
        if let Some(mut child) = self.child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
        let _ = std::fs::remove_dir_all(&self.directory);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn response_requires_the_reviewed_pane_process_and_exact_prompt() {
        let published = serde_json::json!({"id":"7", "token":"12", "agent":"codex", "foreground":123,
            "command":"codex", "screen":"permission menu", "state":"waiting"});
        let action = serde_json::json!({"kind":"respond", "id":"7", "token":"12", "screen":"permission menu", "keys":"\u{1b}[B\r"});
        assert_eq!(response_keys(&action, &published, &published), Some("\u{1b}[B\r"));
        for (field, value) in [("id", serde_json::json!("8")), ("agent", serde_json::json!("claude")),
            ("foreground", serde_json::json!(124)), ("command", serde_json::json!("zsh")),
            ("screen", serde_json::json!("another prompt")), ("state", serde_json::json!("working"))] {
            let mut live = published.clone();
            live[field] = value;
            assert_eq!(response_keys(&action, &published, &live), None, "changed {field}");
        }
        let mut stale = action.clone();
        stale["token"] = "11".into();
        assert_eq!(response_keys(&stale, &published, &published), None);
        for keys in ["y", "1\r", "\r\r", "\u{1b}[B\u{1b}[A\r", "rm -rf /\r"] {
            let mut invalid = action.clone(); invalid["keys"] = keys.into();
            assert_eq!(response_keys(&invalid, &published, &published), None);
        }
    }

    #[test]
    fn palette_rejects_partial_out_of_range_and_extra_channels() {
        assert_eq!(
            parse_palette("10 20 30 40 50 60 70 80 90"),
            Some([[10, 20, 30], [40, 50, 60], [70, 80, 90]])
        );
        for invalid in [
            "",
            "10 20 30",
            "256 0 0 0 0 0 0 0 0",
            "-1 0 0 0 0 0 0 0 0",
            "0 0 0 0 0 0 0 0 0 1",
        ] {
            assert_eq!(parse_palette(invalid), None);
        }
    }
}
