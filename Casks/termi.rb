cask "termi" do
  version "0.1.38"
  sha256 "65898e80b4fe48c82e9aa5e8055596dfef1946e690cb9f6d68658029ef645c47"

  url "https://github.com/mrlemoos/Termi/releases/download/v#{version}/Termi.zip"
  name "Termi"
  desc "Chromeless terminal for coding agents"
  homepage "https://github.com/mrlemoos/Termi"

  depends_on macos: :big_sur
  depends_on arch: :arm64

  app "Termi.app"
end
