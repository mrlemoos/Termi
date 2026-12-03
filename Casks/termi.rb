cask "termi" do
  version "0.1.34"
  sha256 "e4524dc1fcb5be358ce7f7e5d6e89cceedf285c37d11b35886c51565e530aaf8"

  url "https://github.com/mrlemoos/Termi/releases/download/v#{version}/Termi.zip"
  name "Termi"
  desc "Chromeless terminal for coding agents"
  homepage "https://github.com/mrlemoos/Termi"

  depends_on macos: :big_sur
  depends_on arch: :arm64

  app "Termi.app"
end
