cask "termi" do
  version "0.1.49"
  sha256 "40ce7c64813c16748d12e3767344dc4a0f576806ae0eea74570152f8de67e33d"

  url "https://github.com/mrlemoos/Termi/releases/download/v#{version}/Termi.zip"
  name "Termi"
  desc "Chromeless terminal for coding agents"
  homepage "https://github.com/mrlemoos/Termi"

  depends_on macos: :big_sur
  depends_on arch: :arm64

  app "Termi.app"
end
