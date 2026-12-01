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

/// Drawing commands come directly from the tab painter, including its animation phase.
pub fn avatar_commands(shapes: &[eframe::egui::epaint::ClippedShape]) -> String {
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
    json!({"width":32,"height":22,"commands":commands}).to_string()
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
