cask "termi" do
  version "0.1.45"
  sha256 "c9e51fce8c69c3a3292a4489bb1cb1e64c4813c7912c43fd875900c3e902aaeb"

  url "https://github.com/mrlemoos/Termi/releases/download/v#{version}/Termi.zip"
  name "Termi"
  desc "Chromeless terminal for coding agents"
  homepage "https://github.com/mrlemoos/Termi"

  depends_on macos: :big_sur
  depends_on arch: :arm64

  app "Termi.app"
end
