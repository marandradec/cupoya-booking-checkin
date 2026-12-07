# //APORTE: MORA
# Punto de entrada del servicio de tickets (Ruby/Sinatra).
# Ejecutar:  bundle exec rackup -o 127.0.0.1 -p 4567
require "dotenv"
Dotenv.load(File.join(__dir__, ".env"))

require_relative "app"

firmador = CupoYa::FirmadorTickets.new(secreto: ENV.fetch("SECRETO_HMAC_TICKETS") do
  abort "Falta SECRETO_HMAC_TICKETS (revisa tu archivo .env)"
end)
token = ENV.fetch("TOKEN_SERVICIO_TICKETS") do
  abort "Falta TOKEN_SERVICIO_TICKETS (revisa tu archivo .env)"
end

CupoYa::ServicioTickets.configurar(firmador: firmador, token_servicio: token)
run CupoYa::ServicioTickets
