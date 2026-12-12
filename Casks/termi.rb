cask "termi" do
  version "0.1.46"
  sha256 "44ba36fc77ba8cc8ebcc8307c43bbebe96b0fd6784635bd6ec9dbc029f1aa369"

  url "https://github.com/mrlemoos/Termi/releases/download/v#{version}/Termi.zip"
  name "Termi"
  desc "Chromeless terminal for coding agents"
  homepage "https://github.com/mrlemoos/Termi"

  depends_on macos: :big_sur
  depends_on arch: :arm64

  app "Termi.app"
end
