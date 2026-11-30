cask "termi" do
  version "0.1.30"
  sha256 "f682658c7f937b5ec1556c5671bea559312d88a954e4f20dfafc53a04f0b2031"

  url "https://github.com/mrlemoos/Termi/releases/download/v#{version}/Termi.zip"
  name "Termi"
  desc "Chromeless terminal for coding agents"
  homepage "https://github.com/mrlemoos/Termi"

  depends_on macos: :big_sur
  depends_on arch: :arm64

  app "Termi.app"
end
