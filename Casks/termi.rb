cask "termi" do
  version "0.1.31"
  sha256 "f20f5b64a16fcc2827a2fca990ee9efee061826d4fb979ed181bf1cd997571a2"

  url "https://github.com/mrlemoos/Termi/releases/download/v#{version}/Termi.zip"
  name "Termi"
  desc "Chromeless terminal for coding agents"
  homepage "https://github.com/mrlemoos/Termi"

  depends_on macos: :big_sur
  depends_on arch: :arm64

  app "Termi.app"
end
