cask "termi" do
  version "0.1.39"
  sha256 "5923a45b5ca8680e4edca5092817d7681a6152e931461721068e0d604eca6ee5"

  url "https://github.com/mrlemoos/Termi/releases/download/v#{version}/Termi.zip"
  name "Termi"
  desc "Chromeless terminal for coding agents"
  homepage "https://github.com/mrlemoos/Termi"

  depends_on macos: :big_sur
  depends_on arch: :arm64

  app "Termi.app"
end
