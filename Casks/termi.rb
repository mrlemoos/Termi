cask "termi" do
  version "0.1.36"
  sha256 "79bc0fe6b198d417fbda93c60d70a36a5c7aac3056e621c10b303fb47426ab79"

  url "https://github.com/mrlemoos/Termi/releases/download/v#{version}/Termi.zip"
  name "Termi"
  desc "Chromeless terminal for coding agents"
  homepage "https://github.com/mrlemoos/Termi"

  depends_on macos: :big_sur
  depends_on arch: :arm64

  app "Termi.app"
end
