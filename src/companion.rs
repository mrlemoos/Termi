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
