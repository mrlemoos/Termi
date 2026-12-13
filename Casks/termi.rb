cask "termi" do
  version "0.1.48"
  sha256 "2734dbfd8b03168b4411c217a0f36996220a03cdac961b4d8aeb92056cdf449b"

  url "https://github.com/mrlemoos/Termi/releases/download/v#{version}/Termi.zip"
  name "Termi"
  desc "Chromeless terminal for coding agents"
  homepage "https://github.com/mrlemoos/Termi"

  depends_on macos: :big_sur
  depends_on arch: :arm64

  app "Termi.app"
end
