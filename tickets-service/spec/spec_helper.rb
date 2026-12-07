# //APORTE: MORA
ENV["APP_ENV"] = "test"
ENV["RACK_ENV"] = "test"

require "rack/test"
require "json"
require_relative "../app"

# Valores generados SOLO para las pruebas (no son secretos reales).
SECRETO_DE_PRUEBA = ("a1b2c3d4" * 8).freeze
TOKEN_DE_PRUEBA = ("t0k3n-pr" * 5).freeze

RSpec.configure do |config|
  config.include Rack::Test::Methods
  config.expect_with(:rspec) { |c| c.syntax = :expect }
end
