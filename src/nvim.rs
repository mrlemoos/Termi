//! Tree files open in Neovim when it is installed. An nvim already running in a pane on the
//! active screen gets the file over its RPC socket; otherwise a split starts one. Markdown
//! keeps Termi's reader for preview and review notes.

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

/// Files nvim takes. Markdown stays in Termi's reader.
pub fn handles(path: &Path) -> bool {
    let ext = path.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase);
    !matches!(ext.as_deref(), Some("md" | "markdown"))
}

/// Directories to look for `nvim` in: `$PATH`, then where package managers install it.
/// Apps started from Finder get a bare `$PATH`, so the fallbacks matter.
pub fn search_dirs(path_var: &str, home: &Path) -> Vec<PathBuf> {
    let fixed = ["/opt/homebrew/bin", "/usr/local/bin", "/opt/local/bin", "/run/current-system/sw/bin"];
    let homed = [".local/bin", "bin", ".nix-profile/bin", ".local/share/bob/nvim-bin"];
    path_var
        .split(':')
        .filter(|d| !d.is_empty())
        .map(PathBuf::from)
        .chain(fixed.iter().map(PathBuf::from))
        .chain(homed.iter().map(|d| home.join(d)))
        .collect()
}

pub fn binary() -> Option<PathBuf> {
    use std::os::unix::fs::PermissionsExt;
    let path_var = std::env::var("PATH").unwrap_or_default();
    let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
    search_dirs(&path_var, &home)
        .into_iter()
        .map(|d| d.join("nvim"))
        .find(|p| p.metadata().is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0))
}

/// Pid in an nvim default socket name, `nvim.<pid>.0`.
pub fn socket_pid(name: &str) -> Option<u32> {
    name.strip_prefix("nvim.")?.strip_suffix(".0")?.parse().ok()
}

/// nvim's default server sockets under `base`, with their server pids:
/// `$TMPDIR/nvim.$USER/<random>/nvim.<pid>.0` on macOS, `$XDG_RUNTIME_DIR/nvim.<pid>.0` on Linux.
pub fn sockets_in(base: &Path) -> Vec<(u32, PathBuf)> {
    let entries = |d: &Path| std::fs::read_dir(d).into_iter().flatten().flatten().map(|e| e.path()).collect::<Vec<_>>();
    let top = entries(base);
    let nested = top
        .iter()
        .filter(|p| p.file_name().is_some_and(|n| n.to_string_lossy().starts_with("nvim.")) && p.is_dir())
        .flat_map(|u| entries(u))
        .flat_map(|d| entries(&d));
    top.iter()
        .cloned()
        .chain(nested)
        .filter_map(|p| Some((socket_pid(&p.file_name()?.to_string_lossy())?, p)))
        .collect()
}

fn parent(pid: u32) -> Option<i32> {
    let mut info: libc::proc_bsdinfo = unsafe { std::mem::zeroed() };
    let size = std::mem::size_of::<libc::proc_bsdinfo>() as i32;
    let n = unsafe { libc::proc_pidinfo(pid as i32, libc::PROC_PIDTBSDINFO, 0, (&raw mut info).cast(), size) };
    (n == size).then_some(info.pbi_ppid as i32)
}

/// The socket of the nvim leading foreground process group `pgid`. nvim's TUI starts its server
/// as an `--embed` child in a group of its own, so the server matches by parent or by group.
pub fn socket(pgid: i32) -> Option<PathBuf> {
    let mut bases = vec![std::env::temp_dir()];
    bases.extend(std::env::var_os("XDG_RUNTIME_DIR").map(PathBuf::from));
    let ours = |pid: u32| pid as i32 == pgid || parent(pid) == Some(pgid) || unsafe { libc::getpgid(pid as libc::pid_t) } == pgid;
    bases.iter().flat_map(|b| sockets_in(b)).find(|(pid, _)| ours(*pid)).map(|(_, p)| p)
}

/// Vimscript that opens `path`, stepping off a terminal window first so it stays open.
pub fn open_expr(path: &Path) -> String {
    let p = path.to_string_lossy().replace('\'', "''");
    format!("execute((&buftype ==# 'terminal' ? 'wincmd p | ' : '') . 'drop ' . fnameescape('{p}'))")
}

/// Ask the nvim behind `sock` to open `path`. `--remote-expr` fails on a dead socket
/// instead of falling back to editing locally the way `--remote` does.
pub fn open_remote(bin: &Path, sock: &Path, path: &Path) -> bool {
    let child = Command::new(bin)
        .arg("--server")
        .arg(sock)
        .arg("--remote-expr")
        .arg(open_expr(path))
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
    let Ok(mut child) = child else { return false };
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return status.success(),
            Ok(None) if start.elapsed() < Duration::from_secs(2) => std::thread::sleep(Duration::from_millis(10)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return false;
            }
        }
    }
}

/// POSIX single quotes; also valid in fish.
pub fn quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', r"'\''"))
}

/// What to type into a fresh shell to edit `path`. The leading space keeps it out of
/// history where the shell ignores space-prefixed commands.
pub fn shell_line(bin: &Path, path: &Path) -> String {
    format!(" {} -- {}\r", quote(&bin.to_string_lossy()), quote(&path.to_string_lossy()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn markdown_stays_in_termi() {
        assert!(!handles(Path::new("README.md")));
        assert!(!handles(Path::new("notes.MARKDOWN")));
        assert!(handles(Path::new("src/main.rs")));
        assert!(handles(Path::new("Makefile")));
    }

    #[test]
    fn searches_path_then_package_dirs() {
        let dirs = search_dirs("/a::/b", Path::new("/home/u"));
        assert_eq!(dirs[..3], [PathBuf::from("/a"), "/b".into(), "/opt/homebrew/bin".into()]);
        assert!(dirs.contains(&PathBuf::from("/home/u/.local/bin")));
    }

    #[test]
    fn finds_sockets_in_both_layouts() {
        let base = std::env::temp_dir().join(format!("termi-nvim-{}", std::process::id()));
        let nested = base.join("nvim.someone/Ab12");
        std::fs::create_dir_all(&nested).unwrap();
        std::fs::write(nested.join("nvim.42.0"), "").unwrap();
        std::fs::write(base.join("nvim.7.0"), "").unwrap();
        std::fs::write(base.join("nvim.x.0"), "").unwrap();
        let mut got = sockets_in(&base);
        got.sort();
        assert_eq!(got, [(7, base.join("nvim.7.0")), (42, nested.join("nvim.42.0"))]);
        assert_eq!(socket_pid("nvim.123.0"), Some(123));
        assert_eq!(socket_pid("nvim.123.1"), None);
        std::fs::remove_dir_all(base).unwrap();
    }

    /// Against a real nvim when one is installed: its TUI on a pty in a session of its own, like a
    /// pane's foreground job. Find the `--embed` server's socket from the TUI's group, open a file
    /// from a terminal window without replacing it, and fail on the socket once nvim is gone.
    #[test]
    fn opens_in_running_nvim() {
        use std::os::unix::process::CommandExt;
        let Some(bin) = binary() else { return };
        let dir = std::env::temp_dir().join(format!("termi-nvim-live-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("it's.rs");
        std::fs::write(&file, "fn main() {}\n").unwrap();

        let (mut leader, mut follower) = (0, 0);
        let ok = unsafe { libc::openpty(&mut leader, &mut follower, std::ptr::null_mut(), std::ptr::null_mut(), std::ptr::null_mut()) };
        assert_eq!(ok, 0);
        use std::os::fd::FromRawFd;
        let tty = || unsafe { Stdio::from_raw_fd(libc::dup(follower)) };
        let mut nvim = unsafe {
            Command::new(&bin)
                .args(["--clean", "+terminal"])
                .env("TERM", "xterm-256color")
                .stdin(tty())
                .stdout(tty())
                .stderr(tty())
                .pre_exec(|| {
                    libc::setsid();
                    Ok(())
                })
                .spawn()
                .unwrap()
        };
        unsafe { libc::close(follower) };
        // read the screen so the TUI never blocks on a full pty
        let mut screen = unsafe { std::fs::File::from_raw_fd(leader) };
        std::thread::spawn(move || std::io::copy(&mut screen, &mut std::io::sink()));

        /// Kills the TUI and its server even when an assertion fails.
        struct Reap(Vec<i32>);
        impl Drop for Reap {
            fn drop(&mut self) {
                for &pid in &self.0 {
                    unsafe { libc::kill(pid, libc::SIGKILL) };
                }
            }
        }
        let mut reap = Reap(vec![nvim.id() as i32]);

        let start = Instant::now();
        let sock = loop {
            if let Some(s) = socket(nvim.id() as i32) {
                break s;
            }
            assert!(start.elapsed() < Duration::from_secs(5), "no socket for the TUI's group");
            std::thread::sleep(Duration::from_millis(50));
        };
        let server = socket_pid(&sock.file_name().unwrap().to_string_lossy()).unwrap();
        reap.0.push(server as i32);
        let eval = |expr: &str| {
            let out = Command::new(&bin).arg("--server").arg(&sock).args(["--remote-expr", expr]).output().unwrap();
            String::from_utf8_lossy(&out.stdout).trim().to_owned()
        };
        // the socket is up before `+terminal` runs
        while eval("&buftype") != "terminal" {
            assert!(start.elapsed() < Duration::from_secs(5), "terminal never opened");
            std::thread::sleep(Duration::from_millis(50));
        }
        assert!(open_remote(&bin, &sock, &file));
        assert_eq!(eval("expand('%:t')"), "it's.rs");
        assert_eq!(eval("len(filter(getbufinfo(), {_, b -> getbufvar(b.bufnr, '&buftype') ==# 'terminal'}))"), "1");

        let _ = Command::new(&bin).arg("--server").arg(&sock).args(["--remote-expr", "execute('qa!')"]).output();
        let _ = nvim.wait();
        assert!(!open_remote(&bin, &sock, &file), "dead socket must fail, not edit locally");
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn quotes_for_vimscript_and_shell() {
        let p = Path::new("/tmp/it's here.rs");
        assert!(open_expr(p).ends_with("fnameescape('/tmp/it''s here.rs'))"));
        assert_eq!(quote("it's"), r"'it'\''s'");
        assert_eq!(shell_line(Path::new("/bin/nvim"), Path::new("-x.rs")), " '/bin/nvim' -- '-x.rs'\r");
    }
}
