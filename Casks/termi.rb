cask "termi" do
  version "0.1.37"
  sha256 "0f1176912f3b9f223924d9c3295afd09d115cdf8a33c2428e151210444065d5a"

  url "https://github.com/mrlemoos/Termi/releases/download/v#{version}/Termi.zip"
  name "Termi"
  desc "Chromeless terminal for coding agents"
  homepage "https://github.com/mrlemoos/Termi"

  depends_on macos: :big_sur
  depends_on arch: :arm64

  app "Termi.app"
end
