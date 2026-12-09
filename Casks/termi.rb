cask "termi" do
  version "0.1.44"
  sha256 "bb3e4f2b9c6add2bb19056bf3c78e303fb8793197828b5721f906cc96b9a54d6"

  url "https://github.com/mrlemoos/Termi/releases/download/v#{version}/Termi.zip"
  name "Termi"
  desc "Chromeless terminal for coding agents"
  homepage "https://github.com/mrlemoos/Termi"

  depends_on macos: :big_sur
  depends_on arch: :arm64

  app "Termi.app"
end
